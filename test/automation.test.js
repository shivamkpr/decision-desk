'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const Repeats = require('../docs/repeats.js');
const Workspace = require('../docs/workspace.js');
const Portfolio = require('../docs/portfolio.js');
const Guidance = require('../docs/guidance.js');
const Routine = require('../docs/routine.js');
const FollowUp = require('../docs/followup.js');
const Reminders = require('../docs/reminders.js');
const DeskAlerts = require('../docs/background.js');
const { deskStore } = require('../docs/store.js');
const { sampleStudio } = require('../docs/sample.js');

const today = '2027-01-04';
const blank = () => ({ name: 'My desk', notes: [], ideas: [], decisions: [] });
const task = (p, fields, decision, day = today) => Workspace.putTask(p, null,
  { title: 'Check handoff', owner: 'Me', due: today, status: 'Open', ...fields }, decision, day);

test('a blocker, its exact review and the latest meeting share context, even without ideas', () => {
  const p = blank();
  const at = '2027-01-01T10:00:00.000Z';
  const initiative = { id: 1, name: 'Pickup', brief: '', owner: 'Sam', goal: null, created: '2026-12-01', archived: false };
  p.initiatives = [initiative];
  const session = { initiative: 1, title: 'Staff sync', format: 'Weekly', interval: 7, prompts: '', notes: '',
    questions: 'Open Saturday?', next: today };
  const call = Portfolio.decide(p, { title: 'Open weekends', owner: 'Me', reason: 'Shorten waits' }, 1, null, at);
  call.plan = { owner: 'Me', phase: 'In progress', due: today, target: 4, unit: 'days', direction: 'At most', results: [] };
  const source = task(p, { owner: 'Lee' }, call);
  const meeting = Portfolio.capture(p, session, [], [], at);
  const blocked = Workspace.putTask(p, source.id, { ...source, status: 'Blocked', blocker: 'Need roster' }, call, '2026-12-30');
  const original = structuredClone(p);
  const advice = Guidance.suggestions(p, today);
  assert.deepEqual(advice.map(a => [a.action, a.id]), [['task', blocked.id], ['result', 0], ['prep-thread', meeting.id]]);
  assert.match(advice[0].reason, /Lee.*5 days.*standup.*Review and Staff sync today.*Need roster/);
  assert.match(advice[1].reason, /1 delivery task still open/);
  assert.match(advice[2].reason, /1 change since.*Open Saturday/);
  assert.deepEqual(p, original);
  Workspace.putTask(p, blocked.id, { ...blocked, status: 'Done' }, call, today);
  const [row] = FollowUp.reviewTasks(p, today);
  const review = task(p, row.task, call);
  call.plan.results.push({ action: 'Reconsider', lesson: 'Try Friday', actual: 8, phase: 'Shipped', date: today });
  call.plan.due = null;
  Portfolio.capture(p, { ...session, next: null, questions: '' }, [], [], today + 'T10:00:00.000Z');
  assert.deepEqual(Guidance.suggestions(p, today).map(a => a.action), ['linked-task']);
  const plan = Guidance.plan(p, today);
  assert.equal(plan.picks.size, 0);
  assert.match(plan.reasons.get(review.id), /Result already logged/);
  task(p, { title: 'Confirm shift', due: '2027-01-05' }, call);
  assert.deepEqual(Guidance.suggestions(p, today), []);
  initiative.archived = true;
  call.plan.due = today;
  assert.deepEqual(Guidance.suggestions(p, today), []);
  assert.equal(Guidance.plan(p, today).picks.size, 0);
});

test('a moved task uses the next conversation in its current initiative, not its former one', () => {
  const p = blank();
  p.initiatives = [1, 2].map(id => ({ id, name: 'Pilot ' + id, owner: 'Me', goal: null, brief: '', archived: false, created: today }));
  const handoff = task(p, { due: '2027-02-01', initiative: 1 });
  const session = { title: 'Old team', format: 'Weekly', interval: 7, prompts: '', notes: '', questions: '', initiative: 1, next: today };
  Portfolio.capture(p, session, [], [], today + 'T09:00:00.000Z');
  handoff.initiative = 2;
  assert.equal(Guidance.plan(p, today).picks.size, 0);
  Portfolio.capture(p, { ...session, initiative: 2, next: '2027-01-05', title: 'New team' }, [], [], today + 'T10:00:00.000Z');
  const plan = Guidance.plan(p, today);
  assert.deepEqual([...plan.picks], [handoff.id]);
  assert.match(plan.reasons.get(handoff.id), /New team/);
  assert.doesNotMatch(plan.reasons.get(handoff.id), /Old team/);
});

test('a late reconsideration links back to the reviewed decision and counts even a paused open follow-up', () => {
  const p = sampleStudio();
  const reviewed = Workspace.addDecision(p, 'wait', 'value', 'Build', 'Trial');
  reviewed.date = '2027-01-02T10:00:00.000Z';
  reviewed.plan = { owner: 'Alex', target: 4, unit: 'days', direction: 'At most', phase: 'On hold', due: null,
    results: [{ actual: 6, phase: 'On hold', date: today, at: today + 'T10:00:00.000Z', action: 'Reconsider', lesson: 'Try Friday' }] };
  const latest = Workspace.addDecision(p, 'wait', 'value', 'Defer', 'Wait for data');
  latest.date = '2027-01-03T12:00:00.000Z';
  const next = () => Guidance.suggestions(p, today).find(a => a.kind === 'reconsider');
  task(p, {}, latest);
  assert.equal(p.decisions[next().id], reviewed);
  const action = task(p, {}, reviewed);
  assert.equal(next(), undefined);
  assert.ok(!Guidance.plan(p, today).picks.has(action.id));
  Workspace.putTask(p, action.id, { ...action, status: 'Done' }, reviewed, today);
  assert.equal(p.decisions[next().id], reviewed);
  reviewed.plan.due = '2027-01-11';
  assert.equal(next(), undefined);
});

test('a matching manual review follows its round without displacing delivery after a result', () => {
  const p = blank();
  p.preferences = { ...FollowUp.preferences(p), autoPlan: true, focus: 1 };
  const item = Portfolio.decide(p, { title: 'Pilot', owner: 'Me', reason: 'Test demand' });
  item.plan = { owner: 'Me', target: 1, unit: 'day', direction: 'At most', phase: 'Shipped', due: today, results: [] };
  const review = task(p, { title: 'REVIEW: Pilot' }, item);
  const delivery = task(p, { title: 'Report back' }, item);
  const repeating = task(p, { title: 'Review: Pilot', repeat: Repeats.rule('weeks', 1, today) }, item);
  assert.equal(FollowUp.reviewTasks(p, today)[0].existing.id, review.id);
  assert.match(Guidance.suggestions(p, today)[0].reason, /2 delivery tasks/);
  Workspace.setReviewDate(p, item, '2027-01-12');
  assert.ok(!Guidance.plan(p, today).picks.has(review.id));
  assert.equal(FollowUp.reviewTasks(p, '2027-01-12')[0].existing.id, review.id);
  Workspace.setReviewDate(p, item, null);
  item.plan.results.push({ date: today, action: 'Keep', actual: 1, phase: 'Shipped', lesson: 'On time' });
  const copy = Workspace.restore(Workspace.backup(p), p.name);
  assert.deepEqual(Routine.run(copy, today).added, [delivery.id]);
  assert.deepEqual(Guidance.fits(copy, today, 30).map(t => t.id), [delivery.id, repeating.id]);
  assert.match(Guidance.plan(copy, today).reasons.get(review.id), /already logged/);
  Workspace.setReviewDate(p, item, today);
  assert.equal(FollowUp.reviewTasks(p, today)[0].existing, undefined);
});

test('one shared goal compares real readings in the right direction and ignores a future value', () => {
  const p = blank();
  const goal = { id: 1, name: 'Wait', due: '2027-02-01', target: 4, direction: 'At most', unit: 'days',
    archived: false, readings: [{ id: 2, day: '2027-01-01', value: 6, note: '' }, { id: 3, day: today, value: 8, note: '' }] };
  p.goals = [goal];
  p.initiatives = [4, 5].map(id => ({ id, name: 'Desk ' + id, goal: 1, created: today, owner: 'Me', archived: false, brief: '' }));
  const check = () => Guidance.suggestions(p, today).filter(a => a.kind === 'goal');
  assert.equal(check().length, 1);
  assert.match(check()[0].reason, /away.*6 days.*8 days.*At most 4 days/);
  goal.direction = 'At least';
  goal.target = 10;
  assert.deepEqual(check(), []);
  goal.readings.push({ id: 6, day: '2027-01-05', value: 99, note: '' });
  assert.doesNotMatch(check()[0].reason, /99/);
  goal.readings[2].day = today;
  assert.deepEqual(check(), []);
  assert.match(Guidance.suggestions(p, '2027-01-18').find(a => a.kind === 'goal').reason, /refresh/);
  goal.archived = true;
  assert.deepEqual(Guidance.suggestions(p, '2027-01-18').map(a => a.kind), ['empty', 'empty']);
});

test('revisit a deferral only for higher confirmed distinct reach, not another quote or a superseded call', () => {
  const p = sampleStudio();
  const d = Workspace.addDecision(p, 'wait', 'reach', 'Defer', 'No capacity');
  const check = () => Guidance.suggestions(p, today).filter(a => a.kind === 'demand');
  const prior = { ...d.evidence[0], id: Workspace.nextId(p), person: d.evidence[0].person.toLowerCase() };
  p.notes.push(prior);
  assert.deepEqual(check(), []);
  prior.person = 'New person';
  prior.idea = null;
  assert.deepEqual(check(), []);
  prior.idea = d.id;
  assert.equal(check()[0].id, d.id);
  Workspace.addDecision(p, 'wait', 'reach', 'Build', 'Demand grew');
  assert.deepEqual(check(), []);
});

test('time-boxed work and capacity flags skip other owners, blockers, later plans and paused work', () => {
  const p = blank();
  p.preferences = { ...FollowUp.preferences(p), minutes: 45, allowance: 15 };
  task(p, { owner: 'Other' });
  task(p, { planned: '2027-01-05' });
  task(p, { status: 'Blocked', blocker: 'Dependency' });
  task(p, { repeat: { ...Repeats.rule('days', 1, today), paused: true } });
  const small = task(p, { estimate: 10 });
  const reserve = task(p, {});
  const later = task(p, { estimate: 25 });
  const first = task(p, { planned: today, estimate: 10 });
  assert.deepEqual(Guidance.fits(p, today, 15).map(t => t.id), [first.id, small.id, reserve.id]);
  assert.match(Guidance.fits(p, today, 15)[2].reason, /reserved/);
  assert.deepEqual(Guidance.plan(p, today).overflow, [later]);
  assert.match(Guidance.suggestions(p, today).find(a => a.kind === 'capacity').reason, /Focus limit/);
  p.preferences.minutes = 60;
  p.preferences.focus = 4;
  assert.ok(!Guidance.suggestions(p, today).some(a => a.kind === 'capacity'));
});

test('on return, emit repeats before the owner plan and protect explicit picks, missed dates and later plans', () => {
  const p = blank(), yesterday = '2027-01-03', tomorrow = '2027-01-05';
  const add = fields => task(p, { owner: 'Sam', ...fields });
  const manual = add({ planned: today, estimate: 10 });
  const skipped = add({ planned: yesterday });
  const later = add({ planned: tomorrow });
  const large = add({ estimate: 45 });
  const other = task(p, { priority: 1 });
  add({ status: 'Blocked', blocker: 'Locked' });
  assert.equal(Routine.run(p, today), null);
  task(p, { title: 'Count pickups', owner: 'Sam', due: yesterday, status: 'Done',
    repeat: Repeats.rule('days', 1, yesterday) }, null, yesterday);
  p.preferences = { ...FollowUp.preferences(p), autoPlan: true, owner: 'Sam', minutes: 30, allowance: 20 };
  const { created, added } = Routine.run(p, today);
  assert.deepEqual(added, [created[0].id]);
  assert.equal(created[0].planned, today);
  assert.deepEqual([skipped.planned, later.planned, large.planned, other.planned], [yesterday, tomorrow, undefined, undefined]);
  assert.equal(Routine.pending(p, today), false);
  add({ estimate: 1 });
  Routine.undo(p, today);
  assert.equal(manual.planned, today);
  assert.equal(created[0].planned, null);
  assert.equal(created[0].due, today);
  const restored = Workspace.restore(Workspace.backup(p), p.name);
  assert.equal(Routine.run(restored, today), null);
  assert.ok(Routine.pending(restored, tomorrow));
  Workspace.replace(restored, blank());
  assert.equal(restored.lastPlan, undefined);
});

test('the planner favors linked work within priority, but never edits manual overrides on a second visit', () => {
  const p = blank();
  p.preferences = { ...FollowUp.preferences(p), focus: 2, autoPlan: true };
  const item = Portfolio.decide(p, { title: 'Pilot', owner: 'Me', reason: 'Test interest' });
  item.plan = { phase: 'Planned', owner: 'Me', target: 50, direction: 'At least', unit: '%', due: today, results: [] };
  const unlinked = task(p, {});
  const review = task(p, {}, item);
  const urgent = task(p, { priority: 1 });
  assert.deepEqual(Routine.run(p, today).added, [urgent.id, review.id]);
  assert.equal(unlinked.planned, undefined);
  const edited = Workspace.putTask(p, review.id, { ...review, planned: '2027-01-10' }, item);
  Workspace.putTask(p, urgent.id, { ...urgent, status: 'Done' }, null, today);
  assert.equal(Routine.run(p, today), null);
  Routine.undo(p, today);
  assert.equal(edited.planned, '2027-01-10');
  assert.equal(unlinked.planned, undefined);
  const backup = JSON.parse(Workspace.backup(p));
  for (const invalid of [{ added: [edited.id] }, { added: [unlinked.id, unlinked.id] }, { day: 'invalid' }]) {
    backup.workspace.lastPlan = { ...p.lastPlan, ...invalid };
    assert.throws(() => Workspace.restore(JSON.stringify(backup), p.name), /plan/);
  }
  backup.workspace.lastPlan = p.lastPlan;
  backup.workspace.preferences.autoPlan = 'yes';
  assert.throws(() => Workspace.restore(JSON.stringify(backup), p.name), /preferences/);
});

test('only a pure daily update can advance an undo receipt, preserving unrelated occurrences and IDs', () => {
  const before = blank();
  before.preferences = { ...FollowUp.preferences(before), autoPlan: true };
  const day = '2027-01-03';
  task(before, { due: day, status: 'Done', repeat: Repeats.rule('days', 1, day) }, null, day);
  const removed = task(before, { title: 'Another series', due: day, status: 'Done', repeat: Repeats.rule('days', 1, day) }, null, day);
  Routine.run(before, day);
  const after = structuredClone(before);
  Workspace.remove(after, 'task', removed.id);
  const current = structuredClone(after);
  const [generated] = Routine.run(current, today).created;
  const restored = Routine.advance(before, after, current, today);
  assert.deepEqual(restored.tasks.find(t => t.id === generated.id), generated);
  assert.equal(restored.tasks.filter(t => t.repeat).length, 2);
  assert.equal(restored.tasks.find(t => t.repeat && t.title === removed.title).id > generated.id, true);
  assert.equal(Routine.run(restored, today), null);
  assert.doesNotThrow(() => Workspace.validate(restored, restored.name));
  assert.equal(before.tasks.length, 2);
  assert.equal(after.tasks.length, 1);
  task(current, { title: 'Edited in another tab' });
  assert.equal(Routine.advance(before, after, current, today), null);
});

test('a marker-only daily plan keeps undo available without reusing IDs allocated by the original edit', () => {
  const before = blank();
  before.preferences = { ...FollowUp.preferences(before), autoPlan: true };
  const after = structuredClone(before);
  const manual = task(after, { owner: 'Alex' });
  const current = structuredClone(after);
  Routine.run(current, today);
  const restored = Routine.advance(before, after, current, today);
  assert.equal(restored.tasks, undefined);
  assert.deepEqual(restored.lastPlan, current.lastPlan);
  assert.ok(task(restored, {}).id > manual.id);
});

test('daily runs in two tabs commit only once, retry a failed write and use the current preferences', async () => {
  const p = blank();
  const source = task(p, { due: '2027-01-03', status: 'Done', repeat: Repeats.rule('days', 1, '2027-01-03') }, null, '2027-01-03');
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own: structuredClone(p) });
  let raw = null, writes = 0, full = false;
  const storage = { getItem: () => raw, setItem: (_, value) => {
    if (full) throw new Error('Quota');
    raw = value;
    writes++;
  } };
  const first = deskStore(initial, storage, globalThis.navigator?.locks);
  const second = deskStore(initial, storage, globalThis.navigator?.locks);
  const run = tab => tab.write(({ own }, skip) => Routine.run(own, today) || skip);
  assert.ok(Routine.pending(second.read().own, today));
  await first.write(({ own }) => { own.preferences = { ...FollowUp.preferences(own), autoPlan: true }; });
  full = true;
  await assert.rejects(run(first), /Quota/);
  assert.deepEqual(first.read().own.tasks, [source]);
  full = false;
  await Promise.all([run(first), run(second)]);
  assert.equal(writes, 2);
  const copy = second.read().own;
  assert.equal(copy.tasks.length, 2);
  assert.equal(copy.tasks[0].planned, today);
  assert.deepEqual(copy.lastPlan.added, [copy.tasks[0].id]);
});

test('recurring work keeps its calendar anchor across short months, weekends and late completion', () => {
  const next = (due, unit, every = 1, completed) => Repeats.nextDate({ due, completed, repeat: Repeats.rule(unit, every, due) });
  assert.equal(next('2028-01-31', 'months'), '2028-02-29');
  assert.equal(next('2028-02-29', 'months', 12, '2031-02-28'), '2032-02-29');
  assert.equal(next('2027-01-08', 'weekdays'), '2027-01-11');
  assert.equal(next('2027-01-09', 'weekdays'), '2027-01-11');
  assert.equal(next('2027-01-04', 'weeks', 2, '2027-01-19'), '2027-02-01');
  assert.equal(next('2027-03-13', 'days', 3, '2027-03-12'), '2027-03-16');
  assert.equal(next('9999-12-31', 'months'), null);
  assert.equal(next('9999-12-30', 'weeks'), null);
  const p = blank(), due = '2027-01-31';
  task(p, { due, status: 'Done', repeat: Repeats.rule('months', 1, due) }, null, due);
  assert.equal(Workspace.generateRepeats(p, '2027-02-27').length, 0);
  const [feb] = Workspace.generateRepeats(p, '2027-02-28');
  const done = Workspace.putTask(p, feb.id, { ...feb, status: 'Done' }, null, feb.due);
  assert.equal(Repeats.nextDate(done), '2027-03-31');
  const edited = Workspace.putTask(p, done.id, { ...done, due: '2027-02-24' });
  assert.equal(Repeats.nextDate(edited), '2027-03-24');
});

test('catch-up creates one fresh linked task, preserves past work and never reissues an open or blocked task', () => {
  const p = blank();
  p.initiatives = [{ id: 1, name: 'Pickup', brief: '', owner: 'Sam', goal: null, created: today, archived: false }];
  const meeting = Portfolio.capture(p, { initiative: 1, title: 'Sync', format: 'Weekly', interval: 7,
    prompts: '', notes: '', questions: '', next: null }, [], [], today + 'T09:00:00.000Z');
  const call = Portfolio.decide(p, { title: 'Cover weekends', owner: 'Me', reason: 'Keep wait times down' }, 1);
  const source = task(p, { status: 'Done', meeting: meeting.id, planned: today, priority: 1, estimate: 25,
    repeat: Repeats.rule('weekdays', 1, today) }, call);
  p.initiatives[0].archived = true;
  assert.deepEqual(Workspace.generateRepeats(p, '2027-01-17'), []);
  p.initiatives[0].archived = false;
  source.repeat.paused = true;
  assert.deepEqual(Workspace.generateRepeats(p, '2027-01-17'), []);
  source.repeat.paused = false;
  const [current] = Workspace.generateRepeats(p, '2027-01-17');
  assert.equal(p.tasks.length, 2);
  assert.equal(source.completed, today);
  assert.equal(source.repeat, undefined);
  assert.deepEqual(current, { id: source.id + 1, due: '2027-01-15', owner: 'Me', title: source.title,
    decision: call.uid, initiative: 1, status: 'Open', priority: 1, estimate: 25,
    repeat: Repeats.rule('weekdays', 1, today) });
  assert.deepEqual(Workspace.generateRepeats(p, '2027-01-18'), []);
  Workspace.putTask(p, current.id, { ...current, status: 'Blocked', blocker: 'Need log' }, call, '2027-01-18');
  const restored = Workspace.restore(Workspace.backup(p), p.name);
  assert.deepEqual(Workspace.generateRepeats(restored, '2027-02-10'), []);
  assert.equal(restored.tasks[0].due, '2027-01-15');
  Workspace.remove(restored, 'task', current.id);
  assert.deepEqual(Workspace.generateRepeats(restored, '2027-03-10'), []);
});

test('invalid repeat settings are rejected before restore, and replacing from a legacy desk clears schedules', () => {
  const p = blank();
  task(p, { repeat: Repeats.rule('months', 1, today) });
  const raw = Workspace.backup(p);
  for (const changes of [{ anchor: 15 }, { every: 0 }, { every: '2' }, { unit: 'weekdays', every: 2 },
    { unit: 'other' }, { paused: 1 }, { extra: true }]) {
    const data = JSON.parse(raw);
    Object.assign(data.workspace.tasks[0].repeat, changes);
    assert.throws(() => Workspace.restore(JSON.stringify(data), p.name), /task/);
  }
  Workspace.replace(p, Workspace.restore(JSON.stringify({ format: 'decision-desk', version: 5, workspace: blank() }), p.name));
  assert.deepEqual(Repeats.pending(p, today), []);
  assert.equal(p.tasks, undefined);
});

test('snapshot, tab and worker agree on repeats and count a standing blocker only once', () => {
  const p = blank();
  const prior = '2027-01-01';
  const t = task(p, { title: 'Private log', status: 'Done', due: prior, repeat: Repeats.rule('weekdays', 1, prior) }, null, prior);
  task(p, { status: 'Blocked', blocker: 'Private blocker', due: '2027-01-08' }, null, prior);
  const now = new Date(2027, 0, 4, 8);
  assert.deepEqual(Reminders.calendarDays(p, '09:00', now)[0].tasks, ['Private log']);
  assert.deepEqual(Reminders.due(p, now).tasks, ['Private log']);
  assert.deepEqual(Reminders.counts(p, today), [{ date: today, count: 1 }, { date: '2027-01-05', count: 1 }]);
  t.repeat.paused = true;
  assert.equal(Reminders.due(p, now), null);
  assert.deepEqual(Reminders.counts(p, today), [{ date: '2027-01-05', count: 1 }]);
  const friday = new Date(2027, 0, 1, 10);
  const recurring = Reminders.calendar(p.name, [{ tasks: ['Private log'] }], '09:00', true, friday, 'weekdays');
  assert.match(recurring, /DTSTART:20270104T090000\r\n/);
  assert.match(recurring, /RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR/);
  assert.doesNotMatch(recurring, /Private log|Private blocker|ATTENDEE/);
  assert.match(Reminders.calendar(p.name, [], '11:00', false, friday, 'daily'), /DTSTART:20270101T110000.*RRULE:FREQ=DAILY.*BEGIN:VALARM/s);
});

test('background claims survive page saves, foreground alerts and turning off one desk', async () => {
  const p = blank();
  task(p, { title: 'Private handoff', owner: 'Private name' });
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own: structuredClone(p) });
  let raw = null, entries = {}, starts = 0, stops = 0;
  const alerts = { ...DeskAlerts, read: async () => structuredClone(entries), store: async data => { entries = data; },
    remove: async desk => { delete entries[desk]; },
    start: async () => { starts++; }, stop: async () => { stops++; entries = {}; } };
  const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
  const store = deskStore(initial, storage, { request: (_, run) => run() }, alerts);
  await store.write(state => {
    state.reminders = { own: { time: '09:00', background: true } };
  });
  assert.equal(starts, 1);
  assert.doesNotMatch(JSON.stringify(entries), /Private|sample/);
  entries.own.last = today;
  const now = new Date(2027, 0, 4, 9);
  assert.equal((await store.claimReminder('own', now, assert.fail)).day, undefined);
  await store.write(state => { state.reminders.sample = { time: '10:00', background: true }; });
  assert.equal(entries.own.last, today);
  const tomorrow = new Date(2027, 0, 5, 9);
  assert.equal((await store.claimReminder('own', tomorrow, async () => {})).day.tasks.length, 1);
  assert.equal(entries.own.last, '2027-01-05');
  await store.write(state => { delete state.reminders.own; });
  assert.deepEqual(Object.keys(entries), ['sample']);
  await store.write(state => { delete state.reminders.sample; });
  assert.equal(stops, 1);
  assert.deepEqual(entries, {});
});

test('a failed cache read cannot erase a worker delivery or authorize another alert', async () => {
  const own = blank();
  task(own, {});
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own });
  let raw = null, entries, unavailable = false;
  const alerts = { ...DeskAlerts, start: async () => {}, store: async data => { entries = data; },
    read: async () => {
      if (unavailable) throw new Error('Cache unavailable');
      return structuredClone(entries);
    } };
  const store = deskStore(initial, { getItem: () => raw, setItem: (_, data) => { raw = data; } },
    { request: (_, run) => run() }, alerts);
  await store.write(state => { state.reminders = { own: { time: '09:00', background: true } }; });
  entries.own.last = today;
  unavailable = true;
  await store.write(state => { state.mode = 'reach'; });
  assert.equal(store.read().mode, 'reach');
  assert.equal(entries.own.last, today);
  assert.equal(store.alertError, true);
  const now = new Date(2027, 0, 4, 10);
  let shown = 0;
  const show = async () => { shown++; };
  assert.equal((await store.claimReminder('own', now, show)).day, undefined);
  unavailable = false;
  assert.equal((await store.claimReminder('own', now, show)).setting.last, today);
  assert.equal(shown, 0);
  await store.write(state => { state.mode = 'value'; });
  assert.equal(store.read().reminders.own.last, today);
  assert.equal(store.alertError, false);
});

test('only successful delivery consumes the daily reminder, even when tabs race to retry', async () => {
  const own = blank();
  task(own, {});
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own });
  let raw = null, entries;
  const alerts = { ...DeskAlerts, start: async () => {}, read: async () => structuredClone(entries),
    store: async data => { entries = data; } };
  const storage = { getItem: () => raw, setItem: (_, data) => { raw = data; } };
  let queue = Promise.resolve();
  const locks = globalThis.navigator?.locks || { request: (_, run) => queue = queue.then(run, run) };
  const first = deskStore(initial, storage, locks, alerts);
  const other = deskStore(initial, storage, locks, alerts);
  await first.write(state => { state.reminders = { own: { time: '09:00', background: true } }; });
  const now = new Date(2027, 0, 4, 10);
  await assert.rejects(first.claimReminder('own', now, async () => { throw new Error('Not shown'); }), /Not shown/);
  assert.equal(other.read().reminders.own.last, undefined);
  assert.equal(entries.own.last, undefined);
  let shown = 0;
  const show = async day => {
    assert.equal(day.date, today);
    assert.equal(other.read().reminders.own.last, undefined);
    shown++;
  };
  await Promise.all([first, other].map(tab => tab.claimReminder('own', now, show)));
  assert.equal(shown, 1);
  assert.equal(first.read().reminders.own.last, today);
  assert.equal(entries.own.last, today);
});

test('opting out or replacing a desk removes only its schedule even if claims are unreadable', async () => {
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own: blank() });
  let raw = null, full = false, entries, stopped = false;
  const alerts = { ...DeskAlerts, start: async () => {}, store: async data => { entries = data; },
    read: async () => { throw new Error('Cache unavailable'); },
    remove: async desk => { delete entries[desk]; },
    stop: async () => { entries = {}; stopped = true; } };
  const store = deskStore(initial, { getItem: () => raw, setItem: (_, data) => {
    if (full) throw new Error('Quota');
    raw = data;
  } }, { request: (_, run) => run() }, alerts);
  await store.write(state => {
    state.reminders = { own: { time: '09:00', background: true }, sample: { time: '10:00', background: true } };
  });
  entries.sample.last = today;
  const off = state => { state.reminders.own = { time: null, background: false }; };
  full = true;
  await assert.rejects(store.write(off), /storage/i);
  assert.equal(store.read().reminders.own.background, true);
  assert.deepEqual(Object.keys(entries), ['sample']);
  assert.equal(entries.sample.last, today);
  assert.equal(stopped, false);
  full = false;
  await store.write(off);
  assert.equal(store.read().reminders.own.time, null);
  assert.equal(entries.sample.last, today);
  await store.write(state => { delete state.reminders.sample; });
  assert.deepEqual(entries, {});
  assert.equal(stopped, true);
});

test('a failed background registration or cache refresh does not lose work or enable a denied schedule', async () => {
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own: blank() });
  let raw = null;
  const alerts = { ...DeskAlerts, start: async () => { throw new Error('Unavailable'); }, read: async () => ({}),
    store: async () => { throw new Error('Cache full'); } };
  const store = deskStore(initial, { getItem: () => raw, setItem: (_, value) => { raw = value; } },
    { request: (_, run) => run() }, alerts);
  const enable = state => { state.reminders = { own: { time: '09:00', background: true } }; };
  await assert.rejects(store.write(enable), /Background checks unavailable/);
  assert.equal(store.read().reminders, undefined);
  alerts.start = async () => {};
  await store.write(enable);
  await store.write(state => task(state.own, { title: 'Saved despite full cache' }));
  assert.equal(store.read().own.tasks[0].title, 'Saved despite full cache');
  assert.equal(store.alertError, true);
});

test('periodic events honor local times, use count-only alerts and open the originating desk', async () => {
  const handlers = {}, notices = [], clicks = [];
  const entries = {
    own: { time: '09:00', days: [{ date: today, count: 1 }, { date: '2027-01-06', count: 2 }] },
    sample: { time: '11:00', days: [{ date: '2027-01-02', count: 2 }] }
  };
  const cached = new Map(Object.entries(entries).map(([desk, value]) => ['./desk-alert-counts-' + desk, JSON.stringify(value)]));
  let now = new Date(2027, 0, 4, 8, 59);
  class ServiceWorkerGlobalScope {}
  const self = Object.assign(new ServiceWorkerGlobalScope(), {
    addEventListener: (event, fn) => { handlers[event] = fn; },
    registration: { scope: 'https://example.test/desk/', showNotification: (title, data) => notices.push({ title, ...data }) },
    clients: { openWindow: url => clicks.push(url) }
  });
  const caches = {
    match: async key => cached.has(key) ? new Response(cached.get(key)) : undefined,
    open: async () => ({ put: async (key, response) => cached.set(key, await response.text()), delete: key => cached.delete(key) })
  };
  const locks = { request: (key, run) => { assert.equal(key, 'decision-desk:v1'); return run(); } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../docs/background.js'), 'utf8'),
    { self, ServiceWorkerGlobalScope, caches, Response, URL, navigator: { locks }, Date: class { constructor() { return now; } } });
  const fire = (type, data) => {
    let work;
    handlers[type]({ ...data, waitUntil: pending => { work = pending; } });
    return work;
  };
  const tick = () => fire('periodicsync', { tag: DeskAlerts.tag });
  await tick();
  assert.equal(notices.length, 0);
  now.setHours(9, 0);
  await tick();
  await tick();
  assert.equal(notices.length, 1);
  assert.match(notices[0].body, /^1 item needs/);
  assert.equal(JSON.parse(cached.get('./desk-alert-counts-own')).last, today);
  now.setHours(11, 2);
  await tick();
  assert.deepEqual(notices.map(n => n.data.desk), ['own', 'sample']);
  assert.match(notices[1].body, /^2 items need/);
  for (const notice of notices) {
    await fire('notificationclick', { notification: { data: notice.data, close() {} } });
  }
  assert.deepEqual(clicks, ['https://example.test/desk/#today-own', 'https://example.test/desk/#today-sample']);
  now.setDate(6);
  await tick();
  assert.match(notices[2].body, /^3 items need/);
});

test('a rejected first alert save rolls back registration; schedule edits can explicitly retry it', async () => {
  const initial = () => ({ active: 'own', mode: 'value', cutoff: 0.3, sample: sampleStudio(), own: blank() });
  let raw = null, full = true, active = false, attempts = 0;
  const alerts = { ...DeskAlerts, start: async () => { active = true; attempts++; }, stop: async () => { active = false; },
    store: async () => {}, read: async () => ({}) };
  const store = deskStore(initial, { getItem: () => raw, setItem: (_, data) => {
    if (full) throw new Error('Storage full');
    raw = data;
  } }, { request: (_, run) => run() }, alerts);
  const enable = state => { state.reminders = { own: { time: '10:00', background: true } }; };
  await assert.rejects(store.write(enable), /Storage full/);
  assert.equal(active, false);
  full = false;
  await store.write(enable);
  await store.write(enable, true);
  assert.equal(attempts, 3);
  await store.write(state => { delete state.reminders.own; });
  assert.equal(active, false);
});
