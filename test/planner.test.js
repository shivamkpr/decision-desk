'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const Planner = require('../docs/planner.js');
const FollowUp = require('../docs/followup.js');
const Workspace = require('../docs/workspace.js');
const Desk = require('../docs/engine.js');
const { sampleStudio } = require('../docs/sample.js');

const today = '2026-03-09';
const task = (id, fields = {}) => ({
  id, title: 'Check pickup times', owner: 'Sam', due: '2026-03-20', status: 'Open', decision: null, ...fields
});
const ids = tasks => tasks.map(item => item.id);
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

test('filters default omitted fields, trim the query and retain exact owner labels without mutation', () => {
  const defaults = { query: '', owner: '', scope: 'all', status: 'open', priority: '', sort: 'smart' };
  assert.deepEqual(Planner.normalizeFilters(), defaults);
  const input = freeze({ query: '  PICKUP  Sam  ', owner: 'Sam ', priority: '2' });
  assert.deepEqual(Planner.normalizeFilters(input), { ...defaults, query: 'PICKUP  Sam', owner: 'Sam ', priority: '2' });
  assert.equal(input.query, '  PICKUP  Sam  ');
  assert.equal(Planner.normalizeFilters({ query: 'q'.repeat(200), owner: 'o'.repeat(48) }).query.length, 200);
  assert.deepEqual(Planner.normalizeFilters(Object.create(null)), defaults);
});

test('invalid filters, unexpected keys and prototype properties are rejected instead of falling back', () => {
  for (const input of [
    null, [], 'today', 1, { query: null }, { query: 1 }, { query: undefined }, { query: 'a'.repeat(201) },
    { query: 'null\0byte' }, { owner: null }, { owner: 'a'.repeat(49) }, { owner: 'Sam\nPat' },
    { scope: '' }, { scope: 'month' }, { status: 'Open' }, { status: 'all' }, { priority: 1 },
    { priority: '0' }, { priority: '4' }, { sort: 'newest' }, { sort: undefined }, { unknown: '' },
    { constructor: {} }, { prototype: {} }, JSON.parse('{"__proto__":{"scope":"today"}}'),
    Object.create({ scope: 'today' }), { [Symbol('hidden')]: true }
  ]) assert.throws(() => Planner.normalizeFilters(input), /filter/, String(input));
  assert.equal({}.scope, undefined);
});

test('today and week scopes retain overdue deadlines and missed plans, including blocked tasks', () => {
  const tasks = freeze([
    task(1, { due: '2026-03-01' }),
    task(2, { due: today }),
    task(3, { planned: today }),
    task(4, { planned: '2026-02-28', status: 'In progress' }),
    task(5, { due: '2026-03-15' }),
    task(6, { planned: '2026-03-15' }),
    task(7, { due: '2026-03-16', planned: '2026-03-16' }),
    task(8, { planned: null }),
    task(9, { planned: today, status: 'Blocked', blocker: 'No log', blockedSince: '2026-03-01' }),
    task(10, { due: '2026-03-01', status: 'Done', completed: '2026-03-08' }),
    task(11, { due: '2026-03-01', status: 'Blocked', blocker: 'Awaiting keys', blockedSince: today })
  ]);
  const choose = filters => ids(Planner.select(tasks, filters, today)).sort((a, b) => a - b);
  assert.deepEqual(choose({ scope: 'today' }), [1, 2, 3, 4, 9, 11]);
  assert.deepEqual(choose({ scope: 'week' }), [1, 2, 3, 4, 5, 6, 9, 11]);
  assert.deepEqual(choose({ scope: 'all' }), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11]);
  assert.deepEqual(choose({ scope: 'today', status: 'blocked' }), [9, 11]);
  assert.deepEqual(choose({ status: 'done' }), [10]);
});

test('done scopes look back at completion dates, not future deadlines or planned dates', () => {
  const tasks = [
    task(1, { status: 'Done', completed: '2026-03-08', planned: today, due: today }),
    task(2, { status: 'Done', completed: today }),
    task(3, { status: 'Done', completed: '2026-03-15', due: '2026-03-01' }),
    task(4, { status: 'Done', completed: '2026-03-16', planned: today }),
    task(5, { due: today }),
    task(6, { status: 'Done', completed: '2026-03-03' }),
    task(7, { status: 'Done', completed: '2026-03-02' })
  ];
  assert.deepEqual(ids(Planner.select(tasks, { status: 'done', scope: 'today' }, today)), [2]);
  assert.deepEqual(ids(Planner.select(tasks, { status: 'done', scope: 'week' }, today)), [1, 2, 6]);
  assert.equal(Planner.select(tasks, { status: 'done' }, today).length, 6);
});

test('query words combine across title, owner and blocker; owner selection is exact and empty means all', () => {
  const tasks = freeze([
    task(1, { title: 'Collect weekend LOG', owner: 'Sam', status: 'Blocked', blocker: 'Waiting on keys' }),
    task(2, { title: 'Collect weekday log', owner: 'Pat', priority: 1 }),
    task(3, { title: 'Collect weekend log', owner: 'sam', priority: 3 }),
    task(4, { title: 'No reply', owner: 'Sam', priority: 2 })
  ]);
  const filters = freeze({ query: '  KEYS sam LOG  ', status: 'blocked' });
  const before = structuredClone(tasks);
  assert.deepEqual(ids(Planner.select(tasks, filters, today)), [1]);
  assert.deepEqual(ids(Planner.select(tasks, { owner: 'Sam', sort: 'due' }, today)), [1, 4]);
  assert.deepEqual(ids(Planner.select(tasks, { owner: 'sam' }, today)), [3]);
  assert.deepEqual(ids(Planner.select(tasks, { owner: '' }, today)).sort(), [1, 2, 3, 4]);
  assert.deepEqual(ids(Planner.select(tasks, { priority: '2' }, today)), [1, 4]);
  assert.deepEqual(ids(Planner.select(tasks, { priority: '1' }, today)), [2]);
  assert.deepEqual(ids(Planner.select(tasks, { query: 'weekend missing' }, today)), []);
  assert.deepEqual(tasks, before);
});

test('smart, due and priority sorts have deterministic ID ties and never mutate the task list', () => {
  const tasks = freeze([
    task(9, { priority: 1 }),
    task(8, { due: '2026-03-01', priority: 3 }),
    task(7, { due: '2026-03-08' }),
    task(6, { due: '2026-03-30', planned: '2026-03-08', priority: 1 }),
    task(5, { due: today, priority: 3 }),
    task(4, { due: '2026-03-10', priority: 1 }),
    task(3, { due: '2026-03-10', priority: 1 }),
    task(2, { due: '2026-03-10' })
  ]);
  assert.deepEqual(ids(Planner.select(tasks, {}, today)), [7, 8, 6, 5, 3, 4, 9, 2]);
  assert.deepEqual(ids(Planner.select(tasks, { sort: 'due' }, today)), [8, 7, 5, 3, 4, 2, 9, 6]);
  assert.deepEqual(ids(Planner.select(tasks, { sort: 'priority' }, today)), [3, 4, 9, 6, 7, 2, 8, 5]);
  assert.deepEqual(ids(tasks), [9, 8, 7, 6, 5, 4, 3, 2]);
  assert.equal(Planner.select(tasks, {}, today)[0], tasks[2]);
});

test('rolling scopes use calendar dates across month, leap year, year and clock-change boundaries', () => {
  for (const [start, end, beyond] of [
    ['2026-12-29', '2027-01-04', '2027-01-05'],
    ['2028-02-25', '2028-03-02', '2028-03-03'],
    ['2026-03-06', '2026-03-12', '2026-03-13']
  ]) {
    assert.deepEqual(ids(Planner.select([task(1, { due: end }), task(2, { due: beyond })],
      { scope: 'week' }, start)), [1]);
  }
  for (const date of ['2026-02-29', '2026-04-31', '0000-01-01', '2026-3-09', 'not a date']) {
    assert.throws(() => Planner.select([], {}, date), /date/);
  }
});

test('a day plan respects the owner and existing picks, separating blockers, future work and due reviews', () => {
  const tasks = [
    task(1, { planned: today }), task(2, { due: '2026-03-08' }),
    task(3, { due: today, planned: '2026-03-14' }), task(4, { status: 'In progress' }),
    task(5, { due: today, owner: 'Pat' }), task(6, { due: today, status: 'Blocked', blocker: 'No clay' }),
    task(7, { due: today, status: 'Done', completed: today }), task(8, { planned: '2026-03-06' })
  ];
  const decisions = ['Sam', 'Pat'].map(owner => ({ title: 'Pilot', plan: { owner, due: today, results: [] } }));
  const plan = Planner.dayPlan(freeze({ tasks, decisions }), today, 'Sam');
  assert.deepEqual([...plan.picks].sort(), [1, 2, 8]);
  assert.deepEqual(ids(plan.ready).sort(), [1, 2, 3, 4, 8]);
  assert.deepEqual(ids(plan.blocked), [6]);
  assert.deepEqual(plan.reviews.map(r => r.item), [decisions[0]]);
  const busy = tasks.slice(0, 4).map(t => ({ ...t, planned: today }));
  assert.equal(Planner.dayPlan({ tasks: busy, decisions }, today).picks.size, 4);
});

test('weekly review includes both endpoints and separates completed work, decision dates and outcome dates', () => {
  const project = sampleStudio();
  const local = day => new Date(day + 'T12:00:00').toISOString();
  for (const date of ['2026-03-02', '2026-03-03', today, '2026-03-10']) {
    const item = Desk.record(project, 'wait', 'value', 'Explore', 'Synthetic review fixture', true);
    item.date = local(date);
    project.decisions.push(item);
  }
  project.decisions[0].plan = {
    owner: 'Pat', phase: 'Shipped', due: '2026-03-02', direction: 'At least', target: 60, unit: '%',
    results: [
      { date: '2026-03-02', actual: 40, action: 'Reconsider', phase: 'Shipped', lesson: 'Too early' },
      { date: '2026-03-03', actual: 42, action: 'Reconsider', phase: 'Shipped', lesson: 'Still below target' },
      { date: today, actual: 45, action: 'Reconsider', phase: 'Shipped', lesson: 'Test again' },
      { date: '2026-03-10', actual: 60, action: 'Keep', phase: 'Shipped', lesson: 'Future measurement' }
    ]
  };
  project.decisions[1].plan = { ...project.decisions[0].plan, due: today, results: [] };
  project.decisions[2].plan = { ...project.decisions[0].plan, due: '2026-03-10', results: [] };
  project.tasks = [
    task(100, { status: 'Done', completed: '2026-03-02' }),
    task(101, { status: 'Done', completed: '2026-03-03', due: '2026-04-01' }),
    task(102, { status: 'Done', completed: today, due: '2026-03-01' }),
    task(103, { status: 'Done', completed: '2026-03-10' }),
    task(104, { due: '2026-03-01' }),
    task(105, { due: '2026-03-08', status: 'Blocked', blocker: 'No log', blockedSince: '2026-03-01' }),
    task(106, { status: 'Blocked', blocker: 'No key', blockedSince: today }),
    task(107, { due: today })
  ];
  Workspace.validate(project, project.name);
  const before = structuredClone(project);
  freeze(project);
  const result = Planner.weekly(project, today);
  assert.equal(result.from, '2026-03-03');
  assert.equal(result.to, today);
  assert.deepEqual(ids(result.completed), [102, 101]);
  assert.deepEqual(result.decisions, project.decisions.slice(1, 3));
  assert.deepEqual(result.outcomes, project.decisions[0].plan.results.slice(1, 3)
    .map(outcome => ({ item: project.decisions[0], result: outcome })));
  assert.ok(result.outcomes.every(({ item, result }) => !FollowUp.compare(item.plan, result.actual).met));
  assert.deepEqual(ids(result.overdue), [104, 105]);
  assert.deepEqual(ids(result.blocked), [105, 106]);
  assert.deepEqual(result.reviewsDue, [{ item: project.decisions[0], index: 0 }, { item: project.decisions[1], index: 1 }]);
  assert.deepEqual(project, before);
});

test('weekly decisions use local calendar dates at UTC boundaries', () => {
  const script = `
    const Planner = require(${JSON.stringify(require.resolve('../docs/planner.js'))});
    const project = { ideas: [], notes: [], decisions: [
      { id: 'wait', mode: 'value', date: '2026-03-10T01:00:00.000Z' },
      { id: 'move', mode: 'value', date: '2026-03-03T01:00:00.000Z' }
    ] };
    console.log(JSON.stringify(Planner.weekly(project, '2026-03-09').decisions.map(item => item.id)));
  `;
  const result = execFileSync(process.execPath, ['-e', script], {
    env: { ...process.env, TZ: 'America/Los_Angeles' }, encoding: 'utf8'
  });
  assert.deepEqual(JSON.parse(result), ['wait']);
});

test('weekly review handles legacy desks without tasks and returns no implied outcomes', () => {
  const project = { name: 'My desk', ideas: [], notes: [], decisions: [] };
  assert.deepEqual(Planner.weekly(project, '2027-01-03'), {
    from: '2026-12-28', to: '2027-01-03', completed: [], decisions: [], outcomes: [], overdue: [], blocked: [], reviewsDue: []
  });
  project.tasks = [task(1, { status: 'Done', completed: '2027-01-03' })];
  const result = Planner.weekly(project, '2027-01-03');
  assert.equal(result.completed.length, 1);
  assert.deepEqual(result.outcomes, []);
  assert.equal(Planner.weekly(project, '2028-03-03').from, '2028-02-26');
});
