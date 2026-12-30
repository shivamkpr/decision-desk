'use strict';

const Guidance = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const portfolio = typeof module !== 'undefined' ? require('./portfolio.js') : Portfolio;
  const repeats = typeof module !== 'undefined' ? require('./repeats.js') : Repeats;
  const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
  const monthDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  function when(day, today) {
    if (day === today) return 'today';
    if (day > today && day === planner.shiftDate(today, 1)) return 'tomorrow';
    const label = monthDay.format(new Date(day + 'T00:00:00Z'));
    return day.slice(0, 4) === today.slice(0, 4) ? label : label + ' ' + day.slice(0, 4);
  }

  function signals(project, today, meetings = portfolio.upcoming(project)) {
    const tomorrow = planner.shiftDate(today, 1);
    const archived = new Set(project.initiatives?.filter(i => i.archived).map(i => i.id));
    const decisions = new Map(project.decisions.map(d => [d.uid, d]));
    const conversations = new Map();
    // Only a commitment in the last conversation is evidence that the thread covers it.
    for (const meeting of meetings) {
      if (meeting.next > tomorrow) break;
      for (const { id } of meeting.open) {
        const key = meeting.initiative + ':' + id;
        if (!conversations.has(key)) conversations.set(key, meeting);
      }
    }
    const result = new Map();
    const openTasks = new Map((project.tasks || []).filter(t => !t.completed).map(t => [t.id, t.title]));
    for (const task of project.tasks || []) {
      if (task.completed) continue;
      const item = decisions.get(task.decision);
      const plan = item?.plan;
      const review = task.reviewRound !== undefined || follow.matchesReview(task, item);
      const hold = archived.has(task.initiative) ? 'Archived initiative' :
        openTasks.has(task.after) ? 'Waiting on ' + openTasks.get(task.after) :
        task.repeat?.paused ? 'Repeat paused' :
        review && task.reviewRound < plan.results.length ? 'Result already logged for this review' :
        review && plan.due > tomorrow ? 'Review moved to ' + when(plan.due, today) :
        !review && (['On hold', 'Stopped'].includes(plan?.phase) || plan?.results.at(-1)?.action === 'Stop') ?
          'Delivery on hold or stopped' : '';
      if (hold) {
        result.set(task.id, { hold: true, reason: hold });
        continue;
      }
      const related = conversations.get(task.initiative + ':' + task.id);
      const due = plan?.due && plan.due <= tomorrow ? plan.due : null;
      if (due || related) {
        const reason = due && due === related?.next ? 'Review and ' + related.title + ' ' + when(due, today) :
          [due && 'Review ' + when(due, today), related && related.title + ' ' + when(related.next, today)].filter(Boolean).join(' · ');
        result.set(task.id, { weight: due ? 2 : 1, reason });
      }
    }
    return result;
  }

  function plan(project, today, owner = follow.preferences(project).owner, automatic = false) {
    const context = signals(project, today);
    if (automatic) {
      for (const task of project.tasks || []) {
        if (task.planned && task.planned < today) context.set(task.id, { hold: true, reason: 'Move a missed date by hand' });
      }
    }
    return planner.dayPlan(project, today, owner, context);
  }

  function fits(project, today, minutes) {
    const { owner, allowance } = follow.preferences(project);
    const context = signals(project, today);
    const { ready } = planner.dayPlan(project, today, owner, context);
    return ready.filter(t => !context.get(t.id)?.hold && !(t.planned > today) && (t.estimate || allowance) <= minutes)
      .sort((a, b) => Number(b.planned === today) - Number(a.planned === today))
      .map(t => ({ id: t.id, title: t.title, action: 'task', label: 'Open task',
        reason: (t.estimate ? t.estimate + ' min' : allowance + ' min reserved · no estimate') +
          (t.planned === today ? ' · Planned today' : '') + ' · Due ' + when(t.due, today) +
          (context.has(t.id) ? ' · ' + context.get(t.id).reason : '') }));
  }

  function suggestions(project, today, agenda = follow.agenda(project, today)) {
    const { owner, stale, escalate, focus, minutes } = follow.preferences(project);
    const tomorrow = planner.shiftDate(today, 1);
    const rows = portfolio.overview(project, today);
    const byInitiative = new Map(rows.map(row => [row.initiative.id, row]));
    const archived = item => byInitiative.get(item.initiative)?.initiative.archived;
    const meetings = portfolio.upcoming(project);
    const context = signals(project, today, meetings);
    const linked = new Map(), covered = new Set(), requested = new Set();
    const items = [];
    function suggest(kind, title, reason, action, id, label) {
      items.push({ kind, title, reason, action, id, label });
    }
    for (const { task, age, escalate, due, status } of follow.waiting(project, today)) {
      if (!due) continue;
      requested.add(task.id);
      covered.add(task.initiative);
      const blocker = task.blocker ? ' · ' + follow.blockerLabel(task, today, follow.preferences(project).escalate) : '';
      suggest('waiting', task.title, task.owner + ' · ' + status + ' · ' + count(age, 'day') + ' since request' + blocker,
        'request', task.id, escalate ? 'Draft escalation' : 'Follow up');
    }
    for (const t of follow.workload(project.tasks, today).open) {
      if (archived(t)) continue;
      const signal = context.get(t.id);
      if (t.decision && t.reviewRound === undefined) {
        if (!linked.has(t.decision)) linked.set(t.decision, []);
        linked.get(t.decision).push(t);
      }
      if (!t.blocker || signal?.hold || requested.has(t.id)) continue;
      const aged = planner.shiftDate(t.blockedSince, escalate) < today;
      if (!aged && !signal && t.due > today) continue;
      covered.add(t.initiative);
      const timing = signal?.reason || 'Due ' + when(t.due, today);
      const why = [t.owner, follow.blockerLabel(t, today, escalate), timing].join(' · ');
      items.push({ kind: 'blocker', title: t.title, reason: why + '. ' + t.blocker,
        summary: [t.owner, aged && 'Raise at standup', timing].filter(Boolean).join(' · '),
        action: 'task', id: t.id, label: 'Unblock' });
    }
    for (const { item, index } of agenda.due) {
      if (archived(item)) continue;
      const { plan } = item;
      const delivery = (linked.get(item.uid) || []).filter(t => !follow.matchesReview(t, item));
      const detail = delivery.length ? count(delivery.length, 'delivery task') + ' still open.' : 'No result for this review yet.';
      covered.add(item.initiative);
      suggest('review', item.title, plan.owner + ' · Review due ' + when(plan.due, today) + ' · ' + follow.target(plan) +
        '. ' + detail, 'result', index, 'Log result');
    }
    for (const meeting of meetings) {
      if (meeting.next > tomorrow) break;
      const row = byInitiative.get(meeting.initiative);
      const changes = portfolio.changes(row, meeting, today);
      const question = meeting.questions.split('\n').find(q => q.trim());
      const reason = [row.initiative.name, when(meeting.next, today), count(changes.length, 'change') + ' since ' +
        when(portfolio.dateOf(meeting.at), today), question && 'Open question: ' + question.trim()].filter(Boolean).join(' · ');
      covered.add(meeting.initiative);
      suggest('meeting', meeting.title, reason, 'prep-thread', meeting.id, 'Prepare');
    }
    for (const { item, index, change } of agenda.reconsider) {
      if (archived(item) || item.plan?.due || linked.has(item.uid)) continue;
      covered.add(item.initiative);
      suggest('reconsider', item.title, 'You chose Reconsider. No open follow-up. ' + change,
        'linked-task', index, 'Add follow-up');
    }
    for (const g of project.goals || []) {
      if (g.archived) continue;
      const { latest, previous, met, alert, future } = portfolio.goalStatus(g, today, stale);
      const worse = !met && previous && (g.direction === 'At most' ? latest.value > previous.value : latest.value < previous.value);
      if (!alert && !worse && !future && (met || g.due > tomorrow)) continue;
      const actual = latest ? (previous ? follow.measured(previous.value, g.unit) + ' → ' : '') +
        follow.measured(latest.value, g.unit) + ' (' + when(latest.day, today) + ')' : 'No reading';
      const why = future ? 'Check the future date' : worse ? 'Moving away from target' :
        latest && planner.shiftDate(latest.day, stale) <= today ? 'Reading needs a refresh' : 'Check progress';
      suggest('goal', g.name, why + ' · ' + actual + ' vs ' + follow.target(g) + ' by ' + when(g.due, today),
        'reading', g.id, future ? 'Correct date' : 'Log reading');
    }
    const { overflow, reasons } = planner.dayPlan(project, today, owner, context);
    const missed = overflow.filter(t => t.due <= today || t.planned && t.planned < today);
    if (missed.length) {
      suggest('capacity', count(missed.length, 'commitment') + ' outside today’s limits',
        owner + ' · ' + count(focus, 'focus task') + (minutes ? ' · ' + minutes + ' min' : '') +
        '. ' + missed[0].title + ': ' + reasons.get(missed[0].id), 'plan-owner', 'adjust', 'Adjust plan');
    }
    for (const row of rows) {
      const { initiative: i, last, target, work } = row;
      if (i.archived || covered.has(i.id) || target?.met && !row.goal.archived) continue;
      if (!work.open.length && !row.next && !row.tasks.some(t => t.repeat && !t.repeat.paused && repeats.nextDate(t))) {
        suggest('empty', i.name, i.owner + ' · No open commitment or next meeting.', 'initiative-task', i.id, 'Add task');
      } else if (planner.shiftDate(last, stale) <= today) {
        suggest('quiet', i.name, i.owner + ' · No completion, decision, result or meeting since ' + when(last, today) + '.',
          'prep', i.id, 'Prepare check-in');
      }
    }
    const reach = new Map();
    for (const note of project.notes) {
      if (!note.idea) continue;
      if (!reach.has(note.idea)) reach.set(note.idea, new Set());
      reach.get(note.idea).add(note.person.trim().toLowerCase());
    }
    for (const { item } of agenda.changed) {
      if (archived(item) || !['Defer', 'Decline'].includes(item.call) || item.plan?.due && item.plan.due <= today) continue;
      const current = reach.get(item.id)?.size;
      if (current > item.reach) suggest('demand', item.title, 'Confirmed reach rose from ' + item.reach + ' to ' +
        current + ' since ' + item.call + ' (' + when(portfolio.dateOf(item.date), today) + '). Recheck the original trade-off.',
      'inspect', item.id, 'Compare');
    }
    return items;
  }

  return { signals, plan, fits, suggestions };
})();

if (typeof module !== 'undefined') module.exports = Guidance;
