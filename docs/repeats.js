'use strict';

const Repeats = (() => {
  const planner = typeof module !== 'undefined' ? require('./planner.js') : Planner;
  const patterns = [
    ['days', 1, 'Daily'], ['weekdays', 1, 'Weekdays'], ['weeks', 1, 'Weekly'],
    ['weeks', 2, 'Every two weeks'], ['months', 1, 'Monthly'], ['months', 3, 'Quarterly'], ['months', 12, 'Yearly']
  ];
  const date = day => new Date(day + 'T00:00:00Z');
  const dayOfMonth = day => Number(day.slice(8));

  function label({ unit, every }) {
    return patterns.find(([u, n]) => u === unit && n === every)?.[2] || 'Every ' + every + ' ' + unit;
  }

  function rule(unit, every, due, previous) {
    const anchor = unit === 'months' && previous?.repeat?.unit === unit && previous.due === due ?
      previous.repeat.anchor : dayOfMonth(due);
    return { unit, every, anchor, paused: previous?.repeat?.paused || false };
  }

  function valid(repeat, due) {
    if (!repeat || typeof repeat !== 'object' ||
        !Object.keys(repeat).every(k => ['unit', 'every', 'anchor', 'paused'].includes(k))) return false;
    const { unit, every, anchor, paused } = repeat;
    if (!['days', 'weekdays', 'weeks', 'months'].includes(unit) || typeof paused !== 'boolean' ||
        !Number.isInteger(every) || every < 1 || every > 365 || (unit === 'weekdays' && every !== 1) ||
        !Number.isInteger(anchor) || anchor < 1 || anchor > 31) return false;
    return unit !== 'months' || monthDate(due, 0, anchor) === due;
  }

  // Keep the original day across short months: Jan 31 → Feb 28 → Mar 31.
  function monthDate(due, offset, anchor) {
    const d = date(due);
    d.setUTCMonth(d.getUTCMonth() + offset + 1, 0);
    if (d.getUTCFullYear() > 9999) return null;
    d.setUTCDate(Math.min(d.getUTCDate(), anchor));
    return d.toISOString().slice(0, 10);
  }

  // Find the two slots around a date directly, even after years away from the desk.
  function slots(task, day) {
    const { due, repeat: { unit, every, anchor } } = task;
    if (day < due) return { last: null, next: due };
    if (unit === 'months') {
      const start = date(due), end = date(day);
      const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
      let offset = months - months % every;
      if (monthDate(due, offset, anchor) > day) offset -= every;
      return { last: monthDate(due, offset, anchor), next: monthDate(due, offset + every, anchor) };
    }
    let last, next;
    if (unit === 'weekdays') {
      const weekday = date(day).getUTCDay();
      last = planner.shiftDate(day, weekday === 0 ? -2 : weekday === 6 ? -1 : 0);
      if (last < due) last = due;
      next = planner.shiftDate(day, weekday === 5 ? 3 : weekday === 6 ? 2 : 1);
    } else {
      const interval = every * (unit === 'weeks' ? 7 : 1);
      const elapsed = (date(day) - date(due)) / 86400000;
      last = planner.shiftDate(day, -(elapsed % interval));
      next = planner.shiftDate(last, interval);
      if ((date(next) - date(last)) / 86400000 !== interval) next = null;
    }
    return { last, next: next > day ? next : null };
  }

  function nextDate(task) {
    return slots(task, task.completed > task.due ? task.completed : task.due).next;
  }

  function pending(project, today) {
    const archived = new Set(project.initiatives?.filter(i => i.archived).map(i => i.id));
    const due = [];
    for (const task of project.tasks || []) {
      if (!task.repeat || task.repeat.paused || !task.completed || archived.has(task.initiative)) continue;
      const last = slots(task, today).last;
      if (last > task.due && last > task.completed) due.push({ task, due: last });
    }
    return due;
  }

  return { patterns, label, rule, valid, slots, nextDate, pending };
})();

if (typeof module !== 'undefined') module.exports = Repeats;
