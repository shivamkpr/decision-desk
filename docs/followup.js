'use strict';

const FollowUp = (() => {
  const engine = typeof module !== 'undefined' ? require('./engine.js') : Desk;
  const phases = ['Planned', 'In progress', 'Shipped', 'On hold', 'Stopped'];
  const directions = ['At least', 'At most'];
  const actions = ['Keep', 'Reconsider', 'Stop'];
  const defaults = { owner: 'Me', focus: 3, minutes: 0, allowance: 30, escalate: 3, stale: 14, reviewDays: 14,
    responseDays: 7, audience: 'Team', autoPlan: false };
  const preferences = project => project.preferences || defaults;
  const currentDate = (date = new Date()) => {
    const year = date.getFullYear();
    return [year, date.getMonth() + 1, date.getDate()].map(v => String(v).padStart(2, '0')).join('-');
  };

  function later(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return currentDate(date);
  }

  // The first weekday counts as day one. Step in UTC so a clock change never skips a date.
  function deadlines(ideas, start) {
    const date = new Date(start + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.toISOString().slice(0, 10) !== start) return null;
    const dates = [];
    for (const { days } of ideas) {
      if (!Number.isInteger(days) || days < 1 || days > 365) return null;
      let left = days;
      while (left > 0) {
        if (date.getUTCFullYear() > 9999) return null;
        const weekday = date.getUTCDay();
        if (weekday !== 0 && weekday !== 6) left--;
        if (!left) dates.push(date.toISOString().slice(0, 10));
        date.setUTCDate(date.getUTCDate() + 1);
      }
    }
    return dates;
  }

  function compare(plan, actual) {
    const difference = actual - plan.target;
    const gap = Math.abs(Number(difference.toFixed(6)));
    const met = plan.direction === 'At least' ? difference >= 0 : difference <= 0;
    const units = plan.unit === '%' ? 'percentage points' : plan.unit;
    const delta = difference === 0 ? 'exactly on target' :
      measured(gap || '<0.000001', units) + (difference > 0 ? ' above target' : ' below target');
    return { met, delta, advice: met ? 'Check whether the result holds before expanding.' :
      'Revisit the impact estimate and test a smaller change before expanding.' };
  }

  function signal(item, ranking) {
    const index = ranking.findIndex(idea => idea.id === item.id);
    if (index === -1) return 'Idea removed from the backlog';
    const live = ranking[index];
    const changes = [];
    if (item.rank !== index + 1) changes.push('Rank ' + item.rank + ' to ' + (index + 1));
    if (item.score !== live.score) changes.push('Score ' + engine.scoreLabel(item.score) + ' to ' + engine.scoreLabel(live.score));
    const saved = new Map(item.evidence.map(note => [note.id, note]));
    const added = live.evidence.filter(note => !saved.has(note.id)).length;
    const removed = saved.size - (live.evidence.length - added);
    const revised = live.evidence.filter(note => {
      const previous = saved.get(note.id);
      return previous && ['text', 'person', 'source'].some(key => previous[key] !== note[key]);
    }).length;
    if (added) changes.push(added + ' new ' + (added === 1 ? 'note' : 'notes'));
    if (removed) changes.push(removed + ' no longer linked');
    if (revised) changes.push(revised + ' revised');
    if (item.impact !== live.impact || item.days !== live.days) changes.push('Estimates changed');
    if (item.measure !== live.measure) changes.push('Measure changed');
    return changes.join(' · ');
  }

  // Decisions are newest first, but a review of an older bet may be the newest event.
  function latestByIdea(decisions) {
    const latest = new Map();
    decisions.forEach((item, index) => {
      if (item.kind === 'direct') return;
      if (!latest.has(item.id)) latest.set(item.id, { item, index });
      const entry = latest.get(item.id);
      const result = item.plan?.results.at(-1);
      if (result && (entry.item === item || result.at > (entry.result?.at || entry.item.date))) {
        entry.result = result;
        entry.resultPlan = item.plan;
        entry.resultIndex = index;
      }
    });
    return latest;
  }

  function agenda(project, today = currentDate()) {
    const due = [], upcoming = [], unplanned = [], changed = [], reconsider = [];
    const ranking = { value: engine.rank(project), reach: engine.rank(project, 'reach') };
    project.decisions.forEach((item, index) => {
      if (item.plan?.due) {
        (item.plan.due <= today ? due : upcoming).push({ item, index });
      }
      if (item.kind === 'direct') {
        const result = item.plan?.results.at(-1);
        if (result?.action === 'Reconsider') {
          reconsider.push({ item, index, change: compare(item.plan, result.actual).delta + ' · ' + result.lesson });
        }
      }
    });
    for (const { item, index, result, resultIndex } of latestByIdea(project.decisions).values()) {
      if (!ranking[item.mode].some(idea => idea.id === item.id)) continue;
      const ref = { item, index };
      if (!item.plan && ['Build', 'Explore'].includes(item.call)) unplanned.push(ref);
      if (result?.action === 'Reconsider') {
        const reviewed = project.decisions[resultIndex];
        const change = signal(reviewed, ranking[reviewed.mode]);
        reconsider.push({ item: reviewed, index: resultIndex,
          change: [compare(reviewed.plan, result.actual).delta, result.lesson, change].filter(Boolean).join(' · ') });
      } else {
        const change = signal(item, ranking[item.mode]);
        if (change) changed.push({ ...ref, change });
      }
    }
    const byDate = (a, b) => a.item.plan.due.localeCompare(b.item.plan.due);
    return { due: due.sort(byDate), upcoming: upcoming.sort(byDate), unplanned, changed, reconsider };
  }

  function matchesReview(task, item) {
    if (!item?.plan?.due || !item.uid || task.decision !== item.uid || task.repeat) return false;
    return task.reviewRound !== undefined ? task.reviewRound === item.plan.results.length :
      task.due === item.plan.due && task.title.trim().toLowerCase() === ('Review: ' + item.title).toLowerCase();
  }

  function reviewTasks(project, today = currentDate()) {
    const linked = new Map();
    for (const task of project.tasks || []) {
      if (task.decision === null) continue;
      if (!linked.has(task.decision)) linked.set(task.decision, []);
      linked.get(task.decision).push(task);
    }
    const rows = [];
    project.decisions.forEach((item, index) => {
      if (!item.plan?.due || item.plan.due > today) return;
      const { due, owner, results } = item.plan;
      const title = 'Review: ' + item.title;
      // A review can be rescheduled or its task renamed. A recorded result begins the next round.
      const existing = linked.get(item.uid)?.find(task => matchesReview(task, item));
      rows.push({ item, index, existing, task: { title, owner, due, status: 'Open', reviewRound: results.length } });
    });
    return rows.sort((a, b) => a.task.due.localeCompare(b.task.due));
  }

  function workload(tasks = [], today = currentDate()) {
    const open = tasks.filter(t => t.status !== 'Done').sort((a, b) =>
      a.due.localeCompare(b.due) || a.id - b.id);
    const done = tasks.filter(t => t.status === 'Done').sort((a, b) =>
      b.completed.localeCompare(a.completed) || b.id - a.id);
    return {
      open, done,
      blocked: open.filter(t => t.status === 'Blocked'),
      overdue: open.filter(t => t.due < today),
      due: open.filter(t => t.due === today),
      upcoming: open.filter(t => t.due > today),
      finished: done.filter(t => t.completed === today)
    };
  }

  function blockerLabel(task, today = currentDate(), threshold = defaults.escalate) {
    // Subtract calendar dates, not local midnights across daylight saving changes.
    const days = Math.max(0, (Date.parse(today) - Date.parse(task.blockedSince)) / 86400000);
    return (days ? 'Blocked ' + measured(days, 'days') : 'Blocked') + (days > threshold ? ' · Raise at standup' : '');
  }

  function delegated(project, task) {
    return !task.completed && (Boolean(task.followUp) || task.owner.toLowerCase() !== preferences(project).owner.toLowerCase());
  }

  function waiting(project, today = currentDate()) {
    const { responseDays = defaults.responseDays } = preferences(project);
    const archived = new Set(project.initiatives?.filter(i => i.archived).map(i => i.id));
    return (project.tasks || []).filter(t => delegated(project, t) && !archived.has(t.initiative) && !t.repeat?.paused)
      .map(task => {
        const log = task.followUp;
        const age = log ? Math.max(0, (Date.parse(today) - Date.parse(log.asked)) / 86400000) : 0;
        const due = Boolean(log && !log.replied && log.next <= today);
        const escalate = due && age > responseDays && !log.escalated;
        const status = !log ? 'No request logged' : log.replied ? 'Reply logged ' + log.replied :
          escalate ? 'Escalation due' : due ? (log.next < today ? 'Follow-up overdue' : 'Follow up today') :
            'Check ' + log.next;
        return { task, age, due, escalate, status };
      }).sort((a, b) => Number(b.escalate) - Number(a.escalate) || Number(b.due) - Number(a.due) ||
        a.task.due.localeCompare(b.task.due) || a.task.owner.localeCompare(b.task.owner));
  }

  function draftRequest(project, task, escalation, manager) {
    const initiative = project.initiatives?.find(i => i.id === task.initiative);
    const context = initiative ? ' for ' + initiative.name : '';
    const owner = preferences(project).owner;
    const log = task.followUp;
    const body = escalation ?
      'I need help unblocking “' + task.title + '”' + context + '. ' + task.owner + ' owns it, and it’s due ' + task.due +
        '.' + (log && !log.replied ? ' I asked on ' + log.asked + ' and haven’t logged a reply.' : '') +
        '\n\nCould you confirm whether ' + task.owner + ' can deliver or suggest another owner and date?' :
      'Could you confirm the next step and delivery date for “' + task.title + '”' + context + '? The current deadline is ' +
        task.due + '. If that’s at risk, please flag what you need from me.';
    const to = escalation ? manager : task.owner;
    return (to ? 'Hi ' + to + ',' : 'Hi,') + '\n\n' + body + '\n\nThanks' + (owner === 'Me' ? '' : ',\n' + owner);
  }

  function measured(value, unit) {
    if (Math.abs(value) === 1 && /^(seconds|minutes|hours|days|weeks|months|percentage points)$/i.test(unit)) {
      unit = unit.slice(0, -1);
    }
    return value + (unit === '%' ? '' : ' ') + unit;
  }

  function target(plan) {
    return plan.direction + ' ' + measured(plan.target, plan.unit);
  }

  const plain = s => s.replace(/[\\\x60*_{}\[\]()<>#|!~]/g, '\\$&').replace(/\s+/g, ' ');

  function capacityBrief(project, ranked, budget, weights, plan) {
    return [
      '# ' + project.name + ' | Capacity scenario | ' + currentDate(),
      ...(project.name === 'Kiln Club' ? ['', 'Fictional demo workspace.'] : []),
      '', 'Scenario only, not a commitment. ' + plan.days + ' of ' + budget + ' workdays, ' +
        plan.members + ' distinct members, ' + plan.points + ' weighted points.',
      '', 'Maximize total reach × impact × confidence within the budget. Repeated members can add value to more than one idea. Equal points favor fewer days.',
      '', '## Assumptions', '',
      ...ranked.map(idea => '- ' + (plan.picks.includes(idea) ? 'In plan' : weights.get(idea.id) ? 'Not selected' : 'Excluded') +
        ': ' + plain(idea.title) + ' | Reach ' + idea.reach + ' | Impact ' + idea.impact + ' | ' +
        measured(idea.days, 'days') + ' | ' + weights.get(idea.id) + '% weight'), ''
    ].join('\n');
  }

  function taskLine(task, today, threshold) {
    const status = task.blocker ? blockerLabel(task, today, threshold) + ': ' + plain(task.blocker) :
      task.completed ? 'Done ' + task.completed : task.status;
    const plan = !task.completed && task.planned ? ' | Planned ' + task.planned : '';
    const effort = task.estimate ? ' | ' + task.estimate + ' min' : '';
    return '- ' + plain(task.title) + ' | ' + plain(task.owner) + ' | Due ' + task.due + plan + effort + ' | ' + status;
  }

  function brief(item, tasks = [], threshold) {
    let base = item.kind === 'direct' ? [
      '# Decision: ' + plain(item.title), '',
      ...(item.sample ? ['Kiln Club demo workspace. The starter data is fictional.', ''] : []),
      item.date.slice(0, 10) + ' (UTC) | Owner: ' + plain(item.owner), '',
      '**Why:** ' + plain(item.reason), '',
      ...(item.option ? ['**Alternative:** ' + plain(item.option), ''] : []),
      ...(item.measure ? ['**Check:** ' + plain(item.measure), ''] : [])
    ].join('\n') : engine.brief(item);
    const linked = tasks.filter(t => t.decision === item.uid);
    if (linked.length) base += ['', '## Delivery tasks (current)', '', ...linked.map(t => taskLine(t, undefined, threshold)), ''].join('\n');
    const { plan } = item;
    if (!plan) return base;
    return base + [
      '', '## Follow-up', '',
      plain(plan.owner) + ' | ' + plan.phase + ' | Target: ' + plain(target(plan)),
      plan.due ? 'Next review: ' + plan.due : 'No further review scheduled', '',
      ...plan.results.map(r => '- ' + r.date + ' | ' + r.phase + ' | ' + plain(measured(r.actual, plan.unit)) +
        ' (' + plain(compare(plan, r.actual).delta) + ') | ' + r.action + ': ' + plain(r.lesson)), ''
    ].join('\n');
  }

  function dayBrief(project, today = currentDate()) {
    const work = workload(project.tasks, today);
    const { due, upcoming, unplanned, reconsider, changed } = agenda(project, today);
    const decisions = new Map(project.decisions.map(item => [item.uid, item]));
    const lines = ['# ' + project.name + ' | ' + today];
    if (project.name === 'Kiln Club') lines.push('', 'Fictional demo workspace.');
    const section = (label, rows) => {
      if (rows.length) lines.push('', '## ' + label, '', ...rows);
    };
    const describe = task => {
      const item = decisions.get(task.decision);
      return taskLine(task, today, preferences(project).escalate) + (item ? ' | ' + item.call + ': ' + plain(item.title) : '');
    };
    section('Completed today', work.finished.map(describe));
    section('Blocked', work.blocked.map(describe));
    section('Overdue', work.overdue.filter(t => !t.blocker).map(describe));
    section('Still due today', work.due.filter(t => !t.blocker).map(describe));
    section('Planned today, due later', work.upcoming.filter(t => !t.blocker && t.planned === today).map(describe));
    section('Coming up', work.upcoming.filter(t => !t.blocker && t.planned !== today).map(describe));
    section('Decided today', project.decisions.filter(item => currentDate(new Date(item.date)) === today)
      .map(item => '- ' + item.call + ': ' + plain(item.title) + ' | ' + plain(item.reason)));
    section('Outcomes today', project.decisions.flatMap(item => (item.plan?.results || []).filter(r => r.date === today)
      .map(r => '- ' + plain(item.title) + ' | ' + plain(measured(r.actual, item.plan.unit)) + ' vs ' +
        plain(target(item.plan)) + ' | ' + r.action + ': ' + plain(r.lesson))));
    const review = ({ item }) => '- ' + plain(item.title) + ' | ' + plain(item.plan.owner) + ' | ' +
      item.plan.due + ' | ' + plain(target(item.plan));
    section('Reviews due', due.map(review));
    section('To reconsider', reconsider.map(({ item, change }) => '- ' + plain(item.title) + ' | ' + plain(change)));
    section('Changed since the decision', changed.map(({ item, change }) => '- ' + plain(item.title) + ' | ' + plain(change)));
    section('Missing review plans', unplanned.map(({ item }) => '- ' + plain(item.title)));
    section('Next reviews', upcoming.map(review));
    const pending = project.notes.filter(n => !n.idea && !n.parked).length;
    if (pending) section('Inbox', ['- ' + pending + ' pending ' + (pending === 1 ? 'note' : 'notes')]);
    if (!lines.some(line => line.startsWith('## '))) lines.push('', 'No tasks, decisions or reviews to report today.');
    return lines.join('\n') + '\n';
  }

  return { phases, directions, actions, preferences, currentDate, later, deadlines, compare, signal, latestByIdea, agenda, matchesReview,
    workload, reviewTasks, blockerLabel, measured, target, brief, dayBrief, capacityBrief, plain, delegated, waiting, draftRequest };
})();

if (typeof module !== 'undefined') module.exports = FollowUp;
