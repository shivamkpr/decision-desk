'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Workspace = require('../docs/workspace.js');
const FollowUp = require('../docs/followup.js');
const Reporting = require('../docs/reporting.js');
const Guidance = require('../docs/guidance.js');
const Reminders = require('../docs/reminders.js');
const Portfolio = require('../docs/portfolio.js');
const today = '2026-12-28';
const blank = () => ({ name: 'My desk', notes: [], ideas: [], decisions: [] });
const ask = { title: 'Confirm pilot', owner: 'Pat', status: 'Open', due: '2027-01-04', detail: 'private' };

test('asking, waiting, nudging and escalating are different from simply assigning or completing work', () => {
  const p = blank();
  const t = Workspace.putTask(p, null, ask);
  assert.equal(FollowUp.waiting(p, today)[0].due, false);
  t.followUp = { asked: '2026-12-21', next: today, manager: 'Lee', nudged: today };
  assert.equal(FollowUp.waiting(p, today)[0].escalate, false);
  t.followUp.asked = '2026-12-20';
  assert.equal(FollowUp.waiting(p, today)[0].escalate, true);
  const copy = Workspace.restore(Workspace.backup(p), p.name);
  assert.match(Guidance.suggestions(copy, today)[0].reason, /8 days/);
  assert.match(FollowUp.draftRequest(copy, t, true, 'Lee'), /^Hi Lee,[\s\S]*Pat[\s\S]*2026-12-20/);
  assert.doesNotMatch(FollowUp.draftRequest(copy, t, true, 'Lee'), /private/);
  assert.deepEqual(Reminders.counts(p, today), [{ date: today, count: 1 }]);
  t.followUp.escalated = today;
  assert.equal(FollowUp.waiting(p, today)[0].escalate, false);
  t.followUp.replied = today;
  assert.equal(FollowUp.waiting(p, today)[0].due, false);
  assert.equal(t.status, 'Open');
  assert.deepEqual(Reminders.counts(p, today), [{ date: t.due, count: 1 }]);
  Workspace.putTask(p, t.id, { ...t, owner: 'Jo' });
  assert.equal(p.tasks[0].followUp, undefined);
  Workspace.putTask(p, t.id, { ...t, status: 'Done' });
  assert.deepEqual(FollowUp.waiting(p, today), []);
});

test('a check-in, standup and missed deadline on the same commitment trigger only one daily alert', () => {
  const p = blank();
  const t = Workspace.putTask(p, null, { ...ask, status: 'Blocked', blocker: 'Waiting', due: today }, null, '2026-12-21');
  t.followUp = { asked: '2026-12-23', next: today, manager: '' };
  assert.deepEqual(Reminders.counts(p, today), [{ date: today, count: 1 }]);
  assert.equal(Reminders.summary(Reminders.due(p, new Date(today + 'T12:00:00'))), '1 standup flag');
  const advice = Guidance.suggestions(p, today);
  assert.deepEqual(advice.map(a => a.action), ['request']);
  assert.match(advice[0].reason, /Follow up today.*standup/);
  t.followUp.next = '2026-12-20';
  assert.throws(() => Workspace.backup(p), /task/);
});

test('backfilled history is not a new win in an update since the last checkpoint', () => {
  const p = blank();
  Reporting.mark(p, today);
  const earlier = '2026-05-01';
  Workspace.putTask(p, null, { ...ask, status: 'Done' }, null, earlier);
  const d = Portfolio.decide(p, { title: 'First pilot', owner: 'Pat', reason: 'Check demand' }, null, null,
    earlier + 'T12:00:00.000Z');
  d.plan = { owner: 'Pat', direction: 'At least', phase: 'Shipped', target: 60, unit: '%', due: null,
    results: [{ date: earlier, actual: 51, action: 'Keep', phase: 'Shipped', lesson: 'Private' }] };
  p.goals = [{ id: Workspace.nextId(p), name: 'Time', direction: 'At most', target: 4, unit: 'days',
    due: today, archived: false, readings: [{ id: Workspace.nextId(p), day: earlier, value: 6, note: '' }] }];
  const report = Reporting.markdown(Reporting.update(Workspace.restore(Workspace.backup(p), p.name), today, true));
  assert.doesNotMatch(report, /Measured outcomes|Completed work|## Decisions|First pilot/);
  assert.match(report, /Current risks[\s\S]*Target not met/);
});

test('weekly leadership reports include only dated outcomes and limited public fields; a checkpoint compares same-day changes', () => {
  const p = blank();
  p.goals = [{ id: 1, name: 'Pilot time', direction: 'At most', target: 4, unit: 'days', due: '2027-01-01',
    readings: [{ id: 2, day: today, value: 6, note: 'private reading' }], archived: false }];
  p.initiatives = [{ id: 3, goal: 1, name: 'Studio', owner: 'Sam', created: today, brief: 'private text', archived: false }];
  const d = Portfolio.decide(p, { title: 'Try pickup', reason: 'private reason', owner: 'Sam' }, 3, null, today + 'T08:00:00.000Z');
  d.plan = { owner: 'Pat', direction: 'At least', phase: 'Planned', target: 60, unit: '%', due: today, results: [] };
  const t = Workspace.putTask(p, null, { ...ask, status: 'Blocked', blocker: 'private issue' }, d, today);
  const text = (q, last = true, id) => Reporting.markdown(Reporting.update(q, today, last, id));
  assert.match(text(p, false), /Not met|not met/);
  assert.doesNotMatch(text(p, false), /private|Completed work/);
  Reporting.mark(p, today);
  const copy = Workspace.restore(Workspace.backup(p), p.name);
  assert.doesNotMatch(text(copy), /Measured outcomes|## Decisions|Commitment changes/);
  Workspace.putTask(copy, t.id, { ...t, owner: 'Sam', due: '2027-01-05', status: 'Open' }, copy.decisions[0]);
  copy.goals[0].readings.push({ id: Workspace.nextId(copy), day: today, value: 5, note: 'private' });
  copy.decisions[0].plan.results.push({ date: today, actual: 51, lesson: 'private', action: 'Reconsider', phase: 'Shipped' });
  Workspace.putTask(copy, null, { ...ask, title: 'Other work', status: 'Done' }, null, today);
  const result = text(copy);
  assert.match(result, /6 days → 5 days/);
  assert.match(result, /51%.*Target: At least 60%/);
  assert.match(result, /Deadline 2027-01-04 → 2027-01-05.*Owner Pat → Sam/);
  assert.match(result, /Other work/);
  assert.doesNotMatch(text(copy, true, 3), /Other work|private/);
  Reporting.mark(copy, today);
  assert.doesNotMatch(text(copy), /Measured outcomes|Commitment changes|Completed work/);
  copy.report.tasks[0].status = 'Deleted';
  assert.throws(() => Workspace.backup(copy), /baseline/);
});
