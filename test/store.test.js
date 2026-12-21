'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deskStore, requireCurrent } = require('../docs/store.js');
const { sampleStudio } = require('../docs/sample.js');
const Desk = require('../docs/engine.js');
const Workspace = require('../docs/workspace.js');

function tabs(locks = globalThis.navigator?.locks) {
  const initial = () => ({ active: 'sample', mode: 'value', cutoff: 0.3,
    sample: sampleStudio(), own: { name: 'My desk', notes: [], ideas: [], decisions: [] } });
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value)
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
