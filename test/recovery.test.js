'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Workspace = require('../docs/workspace.js');
const Insights = require('../docs/insights.js');
const Portfolio = require('../docs/portfolio.js');
const { sampleStudio } = require('../docs/sample.js');
const reload = p => Workspace.restore(Workspace.backup(p), p.name);
const task = { title: 'Audit', owner: 'Sam', status: 'Open', due: '2027-01-06' };
const call = { title: 'Pilot', owner: 'Lee', reason: 'Demand' };

test('restoring a deleted decision after restart reattaches unchanged links without displacing newer work', () => {
  const p = sampleStudio();
  const d = Portfolio.decide(p, call, null, null, '2026-01-01T00:00:00.000Z');
  d.plan = { owner: 'Lee', phase: 'Planned', direction: 'At most', target: 1, unit: 'days', due: task.due, results: [] };
  const a = Workspace.putTask(p, null, { ...task, reviewRound: 0 }, d);
  const b = Workspace.putTask(p, null, task, d);
  Workspace.remove(p, 'decision', 0);
  const next = Portfolio.decide(p, { ...call, title: 'Launch' });
  Workspace.putTask(p, b.id, task, next);
  const copy = reload(p);
  assert.equal(Workspace.recover(copy, 0), 1);
  assert.deepEqual(copy.decisions.map(d => d.title), ['Launch', 'Pilot']);
  assert.equal(copy.tasks.find(t => t.id === a.id).reviewRound, 0);
  assert.equal(copy.tasks.find(t => t.id === a.id).decision, d.uid);
  assert.equal(copy.tasks.find(t => t.id === b.id).decision, next.uid);
  assert.equal(reload(copy).deleted.length, 0);
});

test('restoring a removed idea recovers pending matches only; conflicting names and malformed history fail safely', () => {
  const p = sampleStudio();
  Workspace.remove(p, 'idea', 'wait');
  p.notes[0].text = 'Different text';
  p.notes[1].idea = 'move';
  const copy = reload(p);
  copy.ideas.push({ ...copy.deleted[0].item, id: 'idea-' + Workspace.nextId(copy) });
  const before = structuredClone(copy);
  assert.throws(() => Workspace.recover(copy, 0), /duplicate/);
  assert.deepEqual(copy, before);
  copy.ideas.pop();
  assert.equal(Workspace.recover(copy, 0), 2);
  assert.deepEqual(copy.notes.slice(0, 3).map(n => n.idea), [null, 'move', 'wait']);
  for (const corrupt of [q => q.deleted[0].kind = 'constructor', q => q.deleted[0].links[0].id = -1,
    q => q.deleted[0].item.title = '', q => q.deleted[0].item.html = 'unexpected']) {
    const raw = JSON.parse(Workspace.backup(p));
    corrupt(raw.workspace);
    assert.throws(() => Workspace.restore(JSON.stringify(raw), p.name), /deleted/);
  }
});

test('deleted tasks retain their ID, release dependencies, and restore with no loss of newer work', () => {
  const p = sampleStudio();
  const a = Workspace.putTask(p, null, task);
  const b = Workspace.putTask(p, null, { ...task, after: a.id, title: 'Run' });
  Workspace.remove(p, 'task', a.id);
  assert.equal(b.after, undefined);
  const copy = reload(p);
  const c = Workspace.putTask(copy, null, task);
  assert.ok(c.id > b.id);
  Workspace.recover(copy, 0);
  assert.equal(copy.tasks.find(t => t.id === b.id).after, a.id);
  assert.equal(copy.tasks.length, 3);
  Workspace.remove(copy, 'task', a.id);
  Workspace.replace(copy, sampleStudio());
  assert.equal(copy.deleted, undefined);
});

test('restoring a backup cannot retarget missing links or historical predictions at new records', () => {
  const p = sampleStudio();
  const old = Workspace.putTask(p, null, task);
  Workspace.remove(p, 'task', old.id);
  Workspace.remove(p, 'note', p.notes.at(-1).id);
  const [note, removed] = p.deleted.map(entry => entry.item);
  for (const [item, field, missing] of [[removed, 'after', old.id + 1], [removed, 'decision', old.id + 2],
    [note, 'idea', 'idea-' + (old.id + 3)]]) {
    const before = item[field];
    item[field] = missing;
    assert.throws(() => Workspace.restore(JSON.stringify({ format: 'decision-desk', version: 7, workspace: p }), p.name), /counter/);
    item[field] = before;
  }
  delete p.lastId;
  removed.after = old.id + 1;
  removed.decision = old.id + 2;
  Insights.route(note, 'wait', { note: { idea: 'idea-' + (old.id + 3) }, score: 0.8 }, 0.3);
  const copy = reload(p);
  const created = Workspace.putTask(copy, null, { ...task, title: 'Unrelated' });
  assert.ok(created.id > old.id + 3);
  assert.equal(Workspace.recover(copy, 1), 2);
  assert.equal(copy.tasks[0].decision, null);
  assert.equal(copy.tasks[0].after, undefined);
});

test('recovery skips just the prerequisite link that would undo a later change by creating a cycle', () => {
  const p = sampleStudio();
  const a = Workspace.putTask(p, null, task);
  const b = Workspace.putTask(p, null, { ...task, after: a.id });
  const c = Workspace.putTask(p, null, { ...task, after: b.id });
  const d = Workspace.putTask(p, null, { ...task, after: b.id });
  Workspace.remove(p, 'task', b.id);
  a.after = c.id;
  assert.equal(Workspace.recover(p, 0), 1);
  const saved = reload(p);
  const after = id => saved.tasks.find(t => t.id === id).after;
  assert.deepEqual([a, b, c, d].map(t => after(t.id)), [c.id, a.id, undefined, b.id]);
});

test('linked records can be deleted and restored together in either order, even across reloads', () => {
  for (const parentFirst of [true, false]) {
    for (const restoreParentFirst of [true, false]) {
      const p = sampleStudio();
      const decision = Portfolio.decide(p, call);
      const a = Workspace.putTask(p, null, task, decision);
      const b = Workspace.putTask(p, null, { ...task, after: a.id });
      const note = p.notes.find(n => !n.idea);
      Insights.route(note, 'wait', null, 0.3);
      const reviews = structuredClone(note.reviews);
      const records = [['decision', 0], ['task', a.id], ['task', b.id], ['idea', 'wait'], ['note', note.id]];
      for (const [kind, id] of parentFirst ? records : [...records].reverse()) Workspace.remove(p, kind, id);
      const copy = reload(p);
      for (const [kind, id] of restoreParentFirst ? records : [...records].reverse()) {
        const index = copy.deleted.findIndex(e => e.kind === kind && (kind === 'decision' || e.item.id === id));
        assert.equal(Workspace.recover(copy, index), 0);
      }
      const saved = reload(copy);
      assert.equal(saved.notes.find(n => n.id === note.id).idea, 'wait');
      assert.deepEqual(saved.notes.find(n => n.id === note.id).reviews, reviews);
      assert.equal(saved.tasks.find(t => t.id === b.id).after, a.id);
      assert.equal(saved.tasks.find(t => t.id === a.id).decision, decision.uid);
    }
  }
});
