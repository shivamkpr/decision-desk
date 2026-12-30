'use strict';

const Portfolio = (() => {
  const workspace = typeof module !== 'undefined' ? require('./workspace.js') : Workspace;
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const formats = [
    { name: 'Weekly check-in', interval: 7, prompts: 'What changed since last time?\nWhich commitment needs help?\nWhat do we need to decide?' },
    { name: 'Decision review', interval: 0, prompts: 'Which options are still open?\nWhat would change our mind?\nWho will check the result?' },
    { name: 'One-on-one', interval: 14, prompts: 'What needs a second opinion?\nWhat can I unblock?\nWhat should we follow up on next time?' }
  ];
  const byId = (rows, id) => rows?.find(item => item.id === id);
  const seriesKey = (initiative, title) => initiative + ':' + title.trim().toLowerCase();
  const dateOf = stamp => follow.currentDate(new Date(stamp));

  // Each title is a separate thread within an initiative. Only its newest session can be due.
  function threads(project) {
    const seen = new Set();
    return (project.meetings || []).filter(m => {
      const key = seriesKey(m.initiative, m.title);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function upcoming(project) {
    const active = new Set(project.initiatives?.filter(i => !i.archived).map(i => i.id));
    return threads(project).filter(m => m.next && active.has(m.initiative)).sort((a, b) => a.next.localeCompare(b.next));
  }

  function readingsAsOf(goal, today) {
    const i = goal.readings.findLastIndex(r => r.day <= today);
    return { latest: goal.readings[i], previous: goal.readings[i - 1], future: goal.readings[i + 1] };
  }

  function goalStatus(goal, today, stale) {
    const { latest, previous, future } = readingsAsOf(goal, today);
    const met = latest && follow.compare(goal, latest.value).met;
    const label = !latest ? 'Not measured' : met ? 'Target met' :
      goal.due < today ? 'Target missed at last check' : 'Target not met yet';
    const alert = !met && goal.due <= today ? (latest ? 'Target not met' : 'No reading') + ' · due ' + goal.due :
      latest && planner.shiftDate(latest.day, stale) <= today ? 'Reading is ' + stale + '+ days old' : '';
    return { latest, previous, future, met, label, alert: goal.archived ? '' : alert };
  }

  function context(project, id) {
    const initiative = byId(project.initiatives, id);
    if (!initiative) return null;
    const belongs = item => item.initiative === id;
    return { initiative, goal: byId(project.goals, initiative.goal),
      tasks: (project.tasks || []).filter(belongs), decisions: project.decisions.filter(belongs),
      meetings: (project.meetings || []).filter(belongs) };
  }

  function overview(project, today = follow.currentDate()) {
    const { stale, escalate } = follow.preferences(project);
    const upcomingMeetings = upcoming(project);
    const latest = follow.latestByIdea(project.decisions);
    const activeIdeas = new Set(project.ideas.map(i => i.id));
    return (project.initiatives || []).map(i => {
      const records = context(project, i.id);
      const { tasks, decisions, meetings, goal } = records;
      const work = follow.workload(tasks, today);
      const next = upcomingMeetings.find(m => m.initiative === i.id);
      const results = decisions.flatMap(d => (d.plan?.results || []).map(r => r.date));
      const last = [i.created, ...meetings.map(m => dateOf(m.at)), ...work.done.map(t => t.completed),
        ...decisions.map(d => dateOf(d.date)), ...results].reduce((a, b) => a > b ? a : b);
      const flags = [];
      const blockers = work.blocked.filter(t => (Date.parse(today) - Date.parse(t.blockedSince)) / 86400000 > escalate);
      const reviews = decisions.filter(d => d.plan?.due && d.plan.due <= today);
      const reconsider = decisions.find(d => {
        if (d.kind === 'direct') return d.plan?.results.at(-1)?.action === 'Reconsider';
        const entry = latest.get(d.id);
        return activeIdeas.has(d.id) && project.decisions[entry.resultIndex] === d && entry.result?.action === 'Reconsider';
      });
      const target = goal && goalStatus(goal, today, stale);
      if (target?.alert) flags.push(goal.name + ': ' + target.alert);
      if (blockers.length) flags.push('Raise at standup: ' + blockers.map(t => t.title + ' (' + t.owner + ')').join('; '));
      if (work.overdue.length) flags.push(work.overdue.length + ' overdue · ' + work.overdue[0].title);
      if (reviews.length) flags.push('Review due: ' + reviews[0].title);
      if (reconsider) flags.push('Reconsider: ' + reconsider.title);
      if (work.blocked.length && !blockers.length) flags.push('Blocked: ' + work.blocked[0].title);
      if (next?.next <= today) flags.push('Meeting due: ' + next.title);
      if (!work.open.length && !target?.met) flags.push('No open task');
      if (planner.shiftDate(last, stale) <= today) flags.push('No completion, decision, result or meeting since ' + last);
      return { ...records, work, next, last, flags, target };
    });
  }

  function decide(project, input, initiative, meeting, at = new Date().toISOString()) {
    const { title, reason, owner, option = '', measure = '' } = input;
    const decision = { uid: workspace.nextId(project), kind: 'direct', call: 'Decision',
      title, reason, owner, option, measure, date: at, sample: project.name === 'Kiln Club' };
    if (initiative) decision.initiative = initiative;
    if (meeting) decision.meeting = meeting;
    project.decisions.unshift(decision);
    return decision;
  }

  function snapshot(records, today) {
    const open = [], done = [];
    for (const t of records.tasks) {
      if (t.completed) done.push(t.id);
      else {
        const { id, title, owner, due, status } = t;
        const row = { id, title, owner, due, status };
        if (t.blocker) row.blocker = t.blocker;
        open.push(row);
      }
    }
    const decisions = records.decisions.map(d => ({ uid: d.uid, title: d.title, round: d.plan?.results.length || 0 }));
    const reading = records.goal && readingsAsOf(records.goal, today).latest;
    return { open, done, decisions, goal: records.goal?.id ?? null, reading: reading?.id ?? null };
  }

  function capture(project, session, calls, actions, at = new Date().toISOString()) {
    const { initiative } = session;
    const id = workspace.nextId(project);
    const decisions = calls.map(call => decide(project, call, initiative, id, at));
    const rows = actions.map(({ title, owner, due, link }) => {
      const decision = link == null ? null : decisions[link];
      if (link != null && !decision) throw new Error('Choose a decision from this meeting.');
      return { id: workspace.nextId(project), title, owner, due, status: 'Open', initiative,
        meeting: id, decision: decision?.uid ?? null };
    });
    if (rows.length) project.tasks = [...rows, ...(project.tasks || [])];
    const meeting = { ...session, id, at, ...snapshot(context(project, initiative), dateOf(at)) };
    (project.meetings ??= []).unshift(meeting);
    return meeting;
  }

  function changes(records, meeting, today = follow.currentDate()) {
    const lines = [];
    const { tasks, decisions, goal } = records;
    const before = new Map(meeting.open.map(t => [t.id, t]));
    const done = new Set(meeting.done);
    for (const task of tasks) {
      const prior = before.get(task.id);
      before.delete(task.id);
      if (task.completed) {
        if (!done.has(task.id)) lines.push('Completed: ' + task.title + ' · ' + task.owner + ' · ' + task.completed);
      } else if (!prior) {
        lines.push((done.has(task.id) ? 'Reopened: ' : 'Added: ') + task.title + ' · ' + task.owner + ' · due ' + task.due);
      } else {
        const edits = ['title', 'owner', 'due', 'status', 'blocker'].filter(key => task[key] !== prior[key])
          .map(key => key + ': ' + (prior[key] || 'none') + ' → ' + (task[key] || 'none'));
        if (edits.length) lines.push(task.title + ' · ' + edits.join(' · '));
      }
    }
    for (const t of before.values()) lines.push('No longer linked: ' + t.title);
    const priorDecisions = new Map(meeting.decisions.map(d => [d.uid, d]));
    for (const d of decisions) {
      const prior = priorDecisions.get(d.uid);
      priorDecisions.delete(d.uid);
      if (!prior) lines.push('New to this initiative: ' + d.title + ' · ' + d.reason);
      for (const r of d.plan?.results.slice(prior?.round || 0) || []) {
        lines.push(d.title + ': ' + follow.measured(r.actual, d.plan.unit) + ' · ' + r.action + ' · ' + r.lesson);
      }
    }
    for (const d of priorDecisions.values()) lines.push('Decision no longer linked: ' + (d.title || '#' + d.uid));
    if (meeting.goal !== (goal?.id ?? null)) lines.push(goal ? 'Now tracking: ' + goal.name : 'Goal unlinked');
    else if (goal) {
      const index = goal.readings.findIndex(r => r.id === meeting.reading);
      let previous = goal.readings[index];
      for (const r of goal.readings.slice(index + 1)) {
        if (r.day > today) break;
        const from = previous ? follow.measured(previous.value, goal.unit) + ' → ' : '';
        lines.push(goal.name + ': ' + from + follow.measured(r.value, goal.unit) + ' · ' + r.day);
        previous = r;
      }
    }
    return lines;
  }

  function briefParts(project, records, audience, today = follow.currentDate(), meeting, prompts) {
    const { initiative, goal, work, flags, decisions, target, next } = records;
    const { measured } = follow;
    const heading = meeting ? 'Prep: ' + meeting.title : audience + ' brief';
    const title = initiative.name + ' · ' + heading;
    const lead = today + ' · Lead: ' + initiative.owner + (initiative.archived ? ' · Archived' : '') +
      (project.name === 'Kiln Club' ? ' · Fictional demo workspace.' : '');
    const aim = goal ? goal.name + (goal.archived ? ' (archived)' : '') + ' · ' + follow.target(goal) + ' by ' + goal.due : 'No goal linked.';
    const latest = target?.latest ? measured(target.latest.value, goal.unit) + ' on ' + target.latest.day +
      ' · ' + target.label : goal ? 'Not measured' : '';
    const sections = [];
    const section = (label, rows) => {
      if (rows.length) sections.push({ label, rows });
    };
    const personal = audience === 'Personal';
    const leadership = audience === 'Leadership';
    if (meeting && personal) {
      const delta = changes(records, meeting, today);
      section('Since ' + dateOf(meeting.at), delta.length ? delta : ['No changes recorded since the last check-in.']);
      section('Questions to resolve', meeting.questions.split('\n').filter(Boolean));
    }
    if (personal && (meeting?.prompts || prompts)) section('Agenda', (meeting?.prompts || prompts).split('\n').filter(Boolean));
    section('Needs attention', flags);
    if (personal && initiative.brief) section('Context', [initiative.brief]);
    if (personal && meeting?.notes) section('Last meeting notes', [meeting.notes]);
    const done = work.done.filter(t => t.completed >= planner.shiftDate(today, -6) && t.completed <= today);
    section('Completed in the last 7 days', done.map(t => t.title + ' | ' + t.owner + ' | ' + t.completed));
    section('Latest decisions', decisions.slice(0, leadership ? 1 : 5).map(d =>
      d.call + ': ' + d.title + (leadership ? '' : ' | ' + d.reason) + (d.plan?.due ? ' | Review ' + d.plan.due : '')));
    section('Measured results', decisions.filter(d => d.plan?.results.length).map(d => {
      const result = d.plan.results.at(-1);
      return d.title + ' | ' + measured(result.actual, d.plan.unit) + ' vs ' + follow.target(d.plan) +
        ' | ' + result.date + ' | ' + result.action;
    }));
    const open = leadership ? work.open.filter(t => !t.blocker).slice(0, 3) : work.open;
    section(leadership ? 'Next commitments' : 'Open commitments', open.map(t =>
      t.title + ' | ' + t.owner + ' | Due ' + t.due + (t.blocker ? ' | Blocked: ' + t.blocker : '')));
    if (leadership) {
      section('Blocked work', work.blocked.map(t => t.title + ' | ' + t.owner + ' | Due ' + t.due));
    }
    if (meeting ? meeting.next : next) {
      const scheduled = meeting || next;
      section('Next meeting', [scheduled.title + ' | ' + scheduled.next]);
    }
    return { title, lead, aim, latest, sections };
  }

  function markdown({ title, lead, aim, latest, sections }) {
    const { plain } = follow;
    const lines = ['# ' + plain(title), '', plain(lead), '', '**Goal:** ' + plain(aim)];
    if (latest) lines.push('**Latest:** ' + plain(latest));
    for (const { label, rows } of sections) lines.push('', '## ' + label, '', ...rows.map(row => '- ' + plain(row)));
    return lines.join('\n') + '\n';
  }

  // Only explicit markers become drafts. Keep every original line, including ambiguous ones.
  function extract(raw, owner, due) {
    const calls = [], actions = [], questions = [], skipped = [];
    for (const [index, line] of raw.split(/\r?\n/).entries()) {
      const match = /^(?:[-*]\s+)?(?:(action|decision|question):\s*|\[ \]\s+)(.*)$/i.exec(line.trim());
      if (!match) continue;
      const kind = match[1]?.toLowerCase() || 'action';
      const [title, second, third, extra] = match[2].split('|').map(v => v.trim());
      if (kind === 'question' && match[2].trim()) questions.push(match[2].trim());
      else if (extra !== undefined || !title) skipped.push(index + 1);
      else if (kind === 'decision' && title.length <= 120 && second && second.length <= 500 && (third || owner).length <= 48) {
        calls.push({ title, reason: second, owner: third || owner });
      } else if (kind === 'action' && title.length <= 140 && (second || owner).length <= 48) {
        try {
          if (third) planner.shiftDate(third, 0);
          actions.push({ title, owner: second || owner, due: third || due });
        } catch { skipped.push(index + 1); }
      } else skipped.push(index + 1);
    }
    return { calls, actions, questions, skipped };
  }

  return { formats, byId, dateOf, seriesKey, threads, upcoming, context, overview, readingsAsOf, goalStatus, decide, capture, changes,
    briefParts, markdown, extract };
})();

if (typeof module !== 'undefined') module.exports = Portfolio;
