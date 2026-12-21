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

  function measured(value, unit) {
    if (Math.abs(value) === 1 && /^(seconds|minutes|hours|days|weeks|months|percentage points)$/i.test(unit)) {
      unit = unit.slice(0, -1);
    }
    return value + (unit === '%' ? '' : ' ') + unit;
  }

  function target(plan) {
    return plan.direction + ' ' + measured(plan.target, plan.unit);
  }

  function brief(item) {
    const base = engine.brief(item);
    const { plan } = item;
    if (!plan) return base;
    const plain = s => s.replace(/[\\\x60*_{}\[\]()<>#|!~]/g, '\\$&').replace(/\s+/g, ' ');
    return base + [
      '', '## Follow-up', '',
      plain(plan.owner) + ' | ' + plan.phase + ' | Target: ' + plain(target(plan)),
      plan.due ? 'Next review: ' + plan.due : 'No further review scheduled', '',
      ...plan.results.map(r => '- ' + r.date + ' | ' + r.phase + ' | ' + plain(measured(r.actual, plan.unit)) +
        ' (' + plain(compare(plan, r.actual).delta) + ') | ' + r.action + ': ' + plain(r.lesson)), ''
    ].join('\n');
  }

  return { phases, directions, actions, currentDate, later, compare, signal, latestByIdea, agenda, measured, target, brief };
})();

if (typeof module !== 'undefined') module.exports = FollowUp;
