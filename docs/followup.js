'use strict';

const FollowUp = (() => {
  const engine = typeof module !== 'undefined' ? require('./engine.js') : Desk;
  const phases = ['Planned', 'In progress', 'Shipped', 'On hold', 'Stopped'];
  const directions = ['At least', 'At most'];
  const actions = ['Keep', 'Reconsider', 'Stop'];
  const currentDate = (date = new Date()) => {
    const year = date.getFullYear();
    return [year, date.getMonth() + 1, date.getDate()].map(v => String(v).padStart(2, '0')).join('-');
  };

  function later(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return currentDate(date);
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
      if (!latest.has(item.id)) latest.set(item.id, { item, index });
      const entry = latest.get(item.id);
      const result = item.plan?.results.at(-1);
      if (result && (entry.item === item || result.at > (entry.result?.at || entry.item.date))) {
        entry.result = result;
        entry.resultPlan = item.plan;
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
    });
    for (const { item, index, result, resultPlan } of latestByIdea(project.decisions).values()) {
      if (!ranking[item.mode].some(idea => idea.id === item.id)) continue;
      const ref = { item, index };
      if (!item.plan && ['Build', 'Explore'].includes(item.call)) unplanned.push(ref);
      const change = signal(item, ranking[item.mode]);
      if (result?.action === 'Reconsider') {
        reconsider.push({ ...ref, change: [compare(resultPlan, result.actual).delta, result.lesson, change].filter(Boolean).join(' · ') });
      } else if (change) changed.push({ ...ref, change });
    }
    const byDate = (a, b) => a.item.plan.due.localeCompare(b.item.plan.due);
    return { due: due.sort(byDate), upcoming: upcoming.sort(byDate), unplanned, changed, reconsider };
  }

  function workload(tasks = [], today = currentDate()) {
    const open = tasks.filter(t => t.status !== 'Done').sort((a, b) =>
      a.due.localeCompare(b.due) || b.id - a.id);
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

  function blockerLabel(task, today = currentDate()) {
    // Subtract calendar dates, not local midnights across daylight saving changes.
    const days = Math.max(0, (Date.parse(today) - Date.parse(task.blockedSince)) / 86400000);
    return (days ? 'Blocked ' + measured(days, 'days') : 'Blocked') + (days > 3 ? ' · Raise at standup' : '');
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

  function taskLine(task, today) {
    const status = task.blocker ? blockerLabel(task, today) + ': ' + plain(task.blocker) :
      task.completed ? 'Done ' + task.completed : task.status;
    return '- ' + plain(task.title) + ' | ' + plain(task.owner) + ' | Due ' + task.due + ' | ' + status;
  }

  function brief(item, tasks = []) {
    let base = engine.brief(item);
    const linked = tasks.filter(t => t.decision === item.uid);
    if (linked.length) base += ['', '## Delivery tasks (current)', '', ...linked.map(t => taskLine(t)), ''].join('\n');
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
      return taskLine(task, today) + (item ? ' | ' + item.call + ': ' + plain(item.title) : '');
    };
    section('Completed today', work.finished.map(describe));
    section('Blocked', work.blocked.map(describe));
    section('Overdue', work.overdue.filter(t => !t.blocker).map(describe));
    section('Still due today', work.due.filter(t => !t.blocker).map(describe));
    section('Coming up', work.upcoming.filter(t => !t.blocker).map(describe));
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

  return { phases, directions, actions, currentDate, later, compare, signal, latestByIdea, agenda,
    workload, blockerLabel, measured, target, brief, dayBrief, capacityBrief };
})();

if (typeof module !== 'undefined') module.exports = FollowUp;
