'use strict';

const Planner = (() => {
  const follow = typeof module !== 'undefined' ? require('./followup.js') : FollowUp;
  const defaults = { query: '', owner: '', scope: 'all', status: 'open', priority: '', sort: 'smart' };
  const options = {
    scope: ['all', 'today', 'week'],
    status: ['open', 'blocked', 'done'],
    priority: ['', '1', '2', '3'],
    sort: ['smart', 'due', 'priority']
  };

  function normalizeFilters(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input) ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(input)) ||
        !Reflect.ownKeys(input).every(key => Object.hasOwn(defaults, key))) {
      throw new Error('Invalid task filters. Use query, owner, scope, status, priority and sort only.');
    }
    const filters = { ...defaults, ...input };
    for (const [key, limit] of [['query', 200], ['owner', 48]]) {
      if (typeof filters[key] !== 'string' || filters[key].length > limit || filters[key].includes('\0') ||
          (key === 'owner' && /[\r\n]/.test(filters[key]))) {
        throw new Error('Invalid task ' + key + ' filter (maximum ' + limit + ' characters).');
      }
    }
    for (const [key, allowed] of Object.entries(options)) {
      if (!allowed.includes(filters[key])) throw new Error('Invalid task ' + key + ' filter.');
    }
    filters.query = filters.query.trim();
    return filters;
  }

  function shiftDate(day, days) {
    const date = new Date(day + 'T00:00:00.000Z');
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000') ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
      throw new Error('Choose a valid calendar date.');
    }
    // Step in UTC, as in FollowUp.deadlines, so daylight saving never skips a calendar day.
    date.setUTCDate(date.getUTCDate() + days);
    if (date.getUTCFullYear() < 1) return '0001-01-01';
    if (date.getUTCFullYear() > 9999) return '9999-12-31';
    return date.toISOString().slice(0, 10);
  }

  function select(tasks = [], filters = {}, today = follow.currentDate()) {
    const selected = normalizeFilters(filters);
    const end = shiftDate(today, selected.scope === 'week' ? 6 : 0);
    const completedFrom = shiftDate(today, selected.scope === 'week' ? -6 : 0);
    const words = selected.query.toLowerCase().split(/\s+/).filter(Boolean);
    const priority = task => task.priority ?? 2;
    const urgency = task => task.status === 'Done' ? 2 :
      task.due < today ? 0 : (task.planned && task.planned <= today) || task.due === today ? 1 : 2;
    const byDue = (a, b) => a.due.localeCompare(b.due);
    const byPriority = (a, b) => priority(a) - priority(b);
    const byId = (a, b) => a.id - b.id;
    const compare = selected.sort === 'due' ? (a, b) => byDue(a, b) || byPriority(a, b) || byId(a, b) :
      selected.sort === 'priority' ? (a, b) => byPriority(a, b) || byDue(a, b) || byId(a, b) :
        (a, b) => urgency(a) - urgency(b) || byPriority(a, b) || byDue(a, b) || byId(a, b);
    return tasks.filter(task => {
      if (selected.status === 'done' ? task.status !== 'Done' :
          selected.status === 'blocked' ? task.status !== 'Blocked' : task.status === 'Done') return false;
      if (selected.owner && task.owner !== selected.owner) return false;
      if (selected.priority && priority(task) !== Number(selected.priority)) return false;
      if (selected.scope !== 'all') {
        // Completed work looks back; open work looks ahead and retains missed plans.
        if (task.status === 'Done') {
          if (!task.completed || task.completed < completedFrom || task.completed > today) return false;
        } else if (!(task.due <= end || (task.planned && task.planned <= end))) return false;
      }
      const text = [task.title, task.owner, task.blocker || ''].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    }).sort(compare);
  }

  function dayPlan(project, today = follow.currentDate(), owner = '', signals = new Map()) {
    const { focus, minutes, allowance } = follow.preferences(project);
    const open = select(project.tasks, { owner }, today);
    const ready = open.filter(task => !task.blocker);
    // Keep overdue work first. Within a date band, prefer a linked review or meeting over a tie on ID.
    const band = task => task.due < today ? 0 : task.due === today || task.planned && task.planned <= today ? 1 : 2;
    if (signals.size) ready.sort((a, b) => band(a) - band(b) || (a.priority ?? 2) - (b.priority ?? 2) ||
      (signals.get(b.id)?.weight || 0) - (signals.get(a.id)?.weight || 0));
    const blocked = open.filter(task => task.blocker);
    const reviews = follow.reviewTasks(project, today).filter(row => !owner || row.task.owner === owner);
    const picks = new Set(ready.filter(task => task.planned === today).map(task => task.id));
    let used = ready.reduce((sum, task) => sum + (picks.has(task.id) ? task.estimate || allowance : 0), 0);
    const reasons = new Map(), overflow = [];
    for (const task of ready) {
      const signal = signals.get(task.id);
      const cost = task.estimate || allowance;
      const why = task.due < today ? 'Overdue' : task.due === today ? 'Due today' :
        task.planned && task.planned < today ? 'Missed work date' : task.status === 'In progress' ? 'In progress' : '';
      let reason = picks.has(task.id) ? 'Already planned' : task.planned > today ? 'Planned for later' :
        signal?.hold ? signal.reason : !why && !signal?.weight ? 'Not due yet' : '';
      if (!reason && (picks.size >= focus || minutes && used + cost > minutes)) {
        reason = picks.size >= focus ? 'Focus limit reached' : cost + ' min needed, ' + Math.max(0, minutes - used) + ' left';
        overflow.push(task);
      }
      if (!reason) {
        picks.add(task.id);
        used += cost;
        reason = why;
      }
      reasons.set(task.id, [reason, signal && signal.reason !== reason ? signal.reason : ''].filter(Boolean).join(' · '));
    }
    return { ready, blocked, reviews, picks, reasons, overflow };
  }

  function weekly(project, today = follow.currentDate()) {
    const from = shiftDate(today, -6);
    const within = day => day >= from && day <= today;
    const work = follow.workload(project.tasks, today);
    return {
      from,
      to: today,
      completed: work.done.filter(task => within(task.completed)),
      decisions: project.decisions.filter(item => within(follow.currentDate(new Date(item.date)))),
      outcomes: project.decisions.flatMap(item => (item.plan?.results || [])
        .filter(result => within(result.date)).map(result => ({ item, result }))),
      overdue: work.overdue,
      blocked: work.blocked,
      reviewsDue: follow.agenda(project, today).due
    };
  }

  return { normalizeFilters, shiftDate, select, dayPlan, weekly };
})();

if (typeof module !== 'undefined') module.exports = Planner;
