'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deskStore, requireCurrent, currentDecision, requireReviewInputs, requireRankingInputs } = require('../docs/store.js');
const { sampleStudio } = require('../docs/sample.js');
const Desk = require('../docs/engine.js');
const Workspace = require('../docs/workspace.js');

function tabs(locks = globalThis.navigator?.locks) {
  const initial = () => ({ active: 'sample', mode: 'value', cutoff: 0.3,
    sample: sampleStudio(), own: { name: 'My desk', notes: [], ideas: [], decisions: [] } });
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key)
  };
  const open = () => deskStore(initial, storage, locks);
  return { first: open(), second: open(), open, storage, initial };
}

test('a stale tab changing preferences cannot erase a decision or another workspace', async () => {
  const { first, second, open } = tabs();
  second.read();
  await first.write(state => {
    state.sample.decisions.push(Desk.record(state.sample, 'wait', 'reach', 'Build', 'Waitlist', true));
    Workspace.addNotes(state.own, [{ person: 'M1', source: 'Other', text: 'Other workspace' }]);
  });
  await second.write(state => { state.mode = 'reach'; });
  const latest = open().read();
  assert.equal(latest.mode, 'reach');
  assert.equal(latest.sample.decisions[0].reason, 'Waitlist');
  assert.equal(latest.own.notes[0].text, 'Other workspace');
});

test('two concurrent additions survive and a conflicting edit leaves the first edit intact', async () => {
  const { first, second } = tabs();
  const stale = second.read().sample.ideas[0];
  await Promise.all([first, second].map((tab, i) =>
    tab.write(state => {
      state.sample.decisions.push(Desk.record(state.sample, 'wait', 'value', 'Explore', 'Decision ' + i, true));
    })));
  assert.equal(first.read().sample.decisions.length, 2);
  await first.write(state => { state.sample.ideas[0].days = 5; });
  await assert.rejects(async () => second.write(state => {
    requireCurrent(stale, state.sample.ideas[0]);
    state.sample.ideas[0].days = 10;
  }), /Another tab/);
  assert.equal(first.read().sample.ideas[0].days, 5);
});

test('a rejected write leaves the last workspace intact and releases the lock', { timeout: 3000 }, async () => {
  const { first, storage } = tabs();
  await first.write(state => { state.active = 'own'; });
  const original = storage.setItem;
  storage.setItem = () => { throw new Error('Full'); };
  await assert.rejects(async () => first.write(state => { state.active = 'sample'; }), /Full/);
  assert.equal(first.read().active, 'own');
  storage.setItem = original;
  await first.write(state => { state.mode = 'reach'; });
  assert.equal(first.read().mode, 'reach');
});

test('without locks, stale replacements still fail but fresh additions are merged', async () => {
  const { first, second } = tabs(null);
  const stale = second.read().sample;
  await first.write(state => Workspace.remove(state.sample, 'idea', 'wait'));
  await assert.rejects(second.write(state => {
    requireCurrent(stale, state.sample);
    Workspace.replace(state.sample, sampleStudio());
  }), /Another tab/);
  await second.write(state => Workspace.addNotes(state.sample, [{ person: 'M1', source: 'Survey', text: 'New' }]));
  assert.equal(first.read().sample.ideas.length, 4);
  assert.equal(first.read().sample.notes.length, 26);
});

test('an invalid saved desk cannot be overwritten by changing preferences', async () => {
  const { first, storage, initial } = tabs();
  const invalid = initial();
  invalid.sample.notes[0].idea = 'gone';
  const raw = JSON.stringify(invalid);
  storage.setItem(first.key, raw);
  await assert.rejects(first.write(state => { state.mode = 'reach'; }), /links/);
  assert.equal(storage.getItem(first.key), raw);
});

test('the old shared setting seeds two independent workspace cutoffs', async () => {
  const { first, second, storage, initial } = tabs();
  storage.setItem(first.key, JSON.stringify({ ...initial(), cutoff: 0.42 }));
  await first.write(state => { state.cutoff = 0.95; });
  assert.equal(second.read().ownCutoff, 0.42);
  await second.write(state => { state.ownCutoff = 0.25; });
  assert.equal(first.read().cutoff, 0.95);
});

test('memory-only mode isolates failed changes and separate tabs', async () => {
  const { initial } = tabs();
  const first = deskStore(initial);
  await first.write(state => { state.active = 'own'; });
  await assert.rejects(first.write(state => { state.sample.ideas[0].days = -1; }), /invalid/);
  assert.equal(first.read().active, 'own');
  assert.equal(first.read().sample.ideas[0].days, 2);
  assert.equal(deskStore(initial).read().active, 'sample');
});

test('task edits follow a stable decision through concurrent inserts but reject replaced or deleted links', async () => {
  const { first, second } = tabs();
  const task = { title: 'Talk to members', owner: 'PM', status: 'Open', due: '2026-08-15' };
  const record = desk => Desk.record(desk, 'wait', 'value', 'Build', 'Pilot', true);
  await first.write(({ sample }) => {
    sample.decisions.push(record(sample));
    Workspace.putTask(sample, null, task, sample.decisions[0]);
  });
  const previous = first.read().sample;
  await second.write(({ sample }) => sample.decisions.unshift(record(sample)));
  await first.write(({ sample }) => {
    const item = currentDecision(previous, sample, 0);
    Workspace.putTask(sample, previous.tasks[0].id, { ...task, owner: 'Sam' }, item);
  });
  const copy = first.read().sample;
  assert.equal(copy.tasks[0].decision, copy.decisions[1].uid);
  assert.equal(copy.decisions[0].uid, undefined);
  copy.decisions[1].reason = 'Different bet';
  assert.throws(() => currentDecision(previous, copy, 0), /Another tab/);
  Workspace.remove(copy, 'decision', 1);
  assert.throws(() => currentDecision(previous, copy, 0), /Another tab/);
});

test('reviews tolerate unrelated task updates but not changed evidence, destinations or cutoff', () => {
  const original = sampleStudio();
  const latest = structuredClone(original);
  Workspace.putTask(latest, null, { title: 'Another task', owner: 'Me', status: 'Done', due: '2026-08-15' });
  latest.ideas[0].days++;
  assert.doesNotThrow(() => requireReviewInputs(original, latest, 0.3, 0.3));
  assert.throws(() => requireReviewInputs(original, latest, 0.3, 0.5), /Another tab/);
  latest.ideas[0].title = 'Different title';
  assert.throws(() => requireReviewInputs(original, latest, 0.3, 0.3), /Another tab/);
  latest.ideas = original.ideas;
  latest.notes.at(-1).text = 'Changed interview';
  assert.throws(() => requireReviewInputs(original, latest, 0.3, 0.3), /Another tab/);
});

test('roadmap previews tolerate unrelated work but reject changed estimates or linked evidence', () => {
  const original = sampleStudio();
  const latest = structuredClone(original);
  Workspace.addNotes(latest, [{ person: 'M1', source: 'Other', text: 'Pending interview' }]);
  Workspace.putTask(latest, null, { title: 'Unrelated', owner: 'Me', due: '2027-01-04', status: 'Open' });
  assert.doesNotThrow(() => requireRankingInputs(original, latest));
  latest.ideas[0].days++;
  assert.throws(() => requireRankingInputs(original, latest), /Another tab/);
  latest.ideas[0].days--;
  latest.notes[0].idea = 'wait';
  assert.throws(() => requireRankingInputs(original, latest), /Another tab/);
});

test('only one tab claims a daily reminder, using the latest work on the opted-in desk', async () => {
  const { first, second, open, storage } = tabs();
  const at = new Date(2026, 2, 9, 9, 0);
  const task = { title: 'Pickup', owner: 'Me', status: 'Open', due: '2026-03-09' };
  await first.write(state => {
    Workspace.putTask(state.sample, null, task);
    Workspace.putTask(state.own, null, task);
    state.reminders = { sample: { time: '09:00' } };
  });
  const original = storage.getItem(first.key);
  const shown = [];
  const show = day => shown.push(day.date);
  assert.ok(!(await first.claimReminder('sample', new Date(at - 60000), show)).day);
  assert.ok(!(await first.claimReminder('own', at, show)).day);
  assert.equal(storage.getItem(first.key), original);
  const claims = await Promise.all([first.claimReminder('sample', at, show), second.claimReminder('sample', at, show)]);
  assert.equal(claims.filter(claim => claim.day).length, 1);
  assert.ok(!(await open().claimReminder('sample', at, show)).day);
  const tomorrow = new Date(2026, 2, 10, 12, 0);
  await second.write(({ sample }) => Workspace.putTask(sample, sample.tasks[0].id, { ...task, status: 'Done' }));
  assert.ok(!(await first.claimReminder('sample', tomorrow, show)).day);
  await second.write(({ sample }) => Workspace.putTask(sample, sample.tasks[0].id, task));
  assert.deepEqual((await first.claimReminder('sample', tomorrow, show)).day.tasks, [task.title]);
  await second.write(state => { state.reminders.sample.time = null; });
  assert.ok(!(await first.claimReminder('sample', new Date(2026, 2, 11, 9), show)).day);
  assert.deepEqual(shown, ['2026-03-09', '2026-03-10']);
});

test('without locks a pending alert neither duplicates nor overwrites work, and rejection releases it', async () => {
  const { first, second } = tabs(null);
  const at = new Date(2026, 2, 9, 9);
  await first.write(state => {
    Workspace.putTask(state.own, null, { title: 'Due today', owner: 'Me', due: '2026-03-09', status: 'Open' });
    state.reminders = { own: { time: '09:00' } };
  });
  const failed = Promise.withResolvers();
  const attempt = first.claimReminder('own', at, () => failed.promise);
  assert.equal((await second.claimReminder('own', at, assert.fail)).day, undefined);
  failed.reject(new Error('Blocked'));
  await assert.rejects(attempt, /Blocked/);
  const retry = await second.claimReminder('own', at, async () => {
    await first.write(state => { state.own.tasks[0].owner = 'Alex'; });
  });
  assert.equal(retry.setting.last, '2026-03-09');
  assert.equal(first.read().own.tasks[0].owner, 'Alex');
});
