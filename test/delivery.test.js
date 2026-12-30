'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Workspace = require('../docs/workspace.js');
const Delivery = require('../docs/delivery.js');
const Guidance = require('../docs/guidance.js');
const friday = '2027-01-01', monday = '2027-01-04';
const desk = () => ({ name: 'My desk', ideas: [], notes: [], decisions: [],
  preferences: { ...require('../docs/followup.js').preferences({}), minutes: 60 } });
const add = (p, title, extra) => Workspace.putTask(p, null,
  { title, due: monday, owner: 'Me', estimate: 60, status: 'Open', ...extra });

test('a weekday delay moves parallel handoffs, accounts for other owners and workspace limits, and stays hypothetical', () => {
  const p = desk();
  const a = add(p, 'A');
  const b = add(p, 'B', { after: a.id, owner: 'Sam' });
  add(p, 'C', { owner: 'Sam' });
  const original = structuredClone(p);
  const result = Delivery.compare(p, friday, { id: a.id, delay: 1 });
  assert.equal(result.wasLate, 0);
  assert.equal(result.late, 1);
  assert.deepEqual(result.rows.map(row => row.end), [monday, '2027-01-05', friday]);
  assert.deepEqual(p, original);
  assert.deepEqual(Delivery.forecast(p, friday, { minutes: 30 }).map(r => r.end), [monday, '2027-01-06', monday]);
  assert.equal(Delivery.apply(p, result.rows.filter(row => row.different)), 2);
  assert.equal(a.planned, monday);
  assert.equal(b.planned, '2027-01-05');
  assert.equal(b.due, monday);
  assert.equal(p.tasks[0].planned, undefined);
});

test('blocker propagation, possible release and owner changes respect saved dates and never mark an item resolved', () => {
  const p = desk();
  const a = add(p, 'A', { status: 'Blocked', blocker: 'Needs input' });
  const b = add(p, 'B', { after: a.id, planned: friday });
  const c = add(p, 'C', { after: b.id, owner: 'Pat' });
  assert.equal(Delivery.forecast(p, friday).filter(r => r.held).length, 3);
  const proposed = Delivery.compare(p, friday, { id: a.id, release: true });
  assert.equal(proposed.held, 0);
  assert.equal(Delivery.apply(p, proposed.rows, false), 1);
  assert.equal(b.planned, friday);
  assert.equal(a.planned, undefined);
  assert.equal(a.status, 'Blocked');
  assert.equal(c.planned, '2027-01-05');
  const handoff = Delivery.compare(p, friday, { id: c.id, after: null, owner: 'Lee' });
  Delivery.apply(p, handoff.rows, true);
  assert.equal(c.owner, 'Lee');
  assert.equal(c.after, undefined);
  assert.doesNotThrow(() => Workspace.backup(p));
});

test('loops and dangling prerequisites are rejected; pending work does not enter the daily plan', () => {
  const p = desk();
  const a = add(p, 'A', { due: friday });
  const b = add(p, 'B', { due: friday, after: a.id });
  assert.throws(() => Delivery.compare(p, friday, { id: a.id, after: b.id }), /loop/);
  assert.throws(() => Delivery.compare(p, friday, { id: a.id, after: 700 }), /missing/);
  a.after = b.id;
  assert.throws(() => Workspace.backup(p), /loop/);
  delete a.after;
  assert.equal(Guidance.signals(p, friday).get(b.id).hold, true);
  assert.deepEqual(Guidance.fits(p, friday, 60).map(t => t.id), [a.id]);
  Workspace.putTask(p, a.id, { ...a, status: 'Done' }, null, friday);
  assert.equal(Guidance.plan(p, friday).picks.has(b.id), true);
  assert.equal(Delivery.forecast(p, '2027-01-02')[0].end, monday);
});
