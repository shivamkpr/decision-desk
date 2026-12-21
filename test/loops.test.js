'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Desk = require('../docs/engine.js');
const Insights = require('../docs/insights.js');
const FollowUp = require('../docs/followup.js');
const Workspace = require('../docs/workspace.js');
const { sampleStudio } = require('../docs/sample.js');

function note(text, id = 40) {
  return { id, person: 'M' + id, text, idea: null, source: 'Survey' };
}

test('theme discovery needs no labels, verifies groups and leaves unrelated and reviewed notes alone', () => {
  const notes = ['Text me when a seat opens in class.', 'A text about an open seat would save me a trip.',
    'Can I reschedule on my phone?', 'I need to reschedule a class without calling.', 'Do you have larger stools?']
    .map((text, i) => note(text, i + 1));
  notes.push({ ...notes[0], id: 6, parked: true }, { ...notes[1], id: 7, idea: 'wait' });
  const { groups, passes, unmatched } = Insights.discover(notes);
  assert.equal(passes, 2);
  assert.equal(unmatched, 1);
  assert.deepEqual(groups.map(group => group.notes.map(n => n.id)), [[1, 2], [3, 4]]);
  assert.ok(groups[1].shared.includes('reschedule'));
  assert.ok(notes.slice(0, 5).every(Insights.pending));
  assert.equal(Insights.discover([note('hello'), note('goodbye')]).groups.length, 0);
});

test('discovery keeps a repeated request across members and bounds the scan without losing the rest', () => {
  const repeated = Array.from({ length: 501 }, (_, i) => note('New seat alerts', i + 1));
  const { groups, examined, passes } = Insights.discover(repeated);
  assert.equal(examined, 500);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].notes.length, 500);
  assert.equal(passes, 1);
  assert.ok(repeated.every(Insights.pending));
});

test('duplicates are scoped to the member and include earlier rows in the batch', () => {
  const original = note('Friday pottery class!');
  const rows = [{ ...original, person: ' m40 ', text: ' FRIDAY  pottery class' },
    { ...original, person: 'A2' }, { ...original, person: 'a2' }, note('Saturday class')];
  assert.deepEqual(Insights.duplicates([original], rows), [true, false, true, false]);
});

test('a no-fit review stops a repeated error; undo or correcting the label changes future predictions', () => {
  const desk = sampleStudio();
  const text = 'I need a receipt for the workshop fee, not a refund.';
  const row = note(text);
  desk.notes.unshift(row);
  const first = Insights.reviewer(desk.notes)(text, 0.3);
  assert.equal(first.suggested, 'split');
  Insights.route(row, 'park', first, 0.3);
  const restored = Workspace.restore(Workspace.backup(desk), desk.name);
  const again = Insights.reviewer(restored.notes)(text.toUpperCase().replace(',', ''), 0.3);
  assert.equal(again.suggested, null);
  assert.match(again.hold, /set aside/);
  assert.equal(Insights.reviewer(restored.notes)('Please split the workshop fee across cards', 0.3).suggested, 'split');
  Insights.route(row, 'open', null, 0.3);
  assert.equal(Insights.reviewer(desk.notes)(text, 0.3).suggested, 'split');
  Insights.route(row, 'move', first, 0.3);
  assert.equal(Insights.reviewer(desk.notes)(text, 0.3).suggested, 'move');
  desk.notes.push({ ...note(text, 41), parked: true });
  assert.match(Insights.reviewer(desk.notes)(text, 0.3).hold, /Conflicting/);
  assert.equal(Insights.reviewer(sampleStudio().notes)(text, 0.3).suggested, 'split');
});

test('personal replay uses pre-review scores, not the newly linked text or simulated training labels', () => {
  const desk = sampleStudio();
  assert.equal(Insights.replay(desk.notes, 0.3).rows.length, 0);
  const rows = [note('A seat', 40), note('Receipt', 41), note('New wording', 42)];
  Insights.route(rows[0], 'wait', { note: { idea: 'wait' }, score: 0.33 }, 0.3);
  Insights.route(rows[1], 'park', { note: { idea: 'split' }, score: 0.34 }, 0.3);
  Insights.route(rows[2], 'wait', { note: null, score: 0 }, 0.3);
  const report = Insights.replay(rows, 0.35);
  assert.equal(report.held, 3);
  assert.equal(report.lost.length, 1);
  assert.equal(report.avoided.length, 1);
  assert.equal(report.precision, null);
  const live = Insights.replay(rows, 0.3);
  assert.equal(live.precision, 0.5);
  assert.equal(live.coverage, 2 / 3);
  Insights.route(rows[1], 'split', null, 0.3);
  assert.equal(Insights.replay(rows, 0.3).correct, 2);
});

test('a migrated link enters replay on its first review from Pending, not when it is reopened', () => {
  const desk = sampleStudio();
  const row = desk.notes[0];
  Insights.route(row, 'open', null, 0.3);
  assert.equal(Insights.replay(desk.notes, 0.3).rows.length, 0);
  const match = Insights.reviewer(desk.notes)(row.text, 0);
  Insights.route(row, 'wait', match, 0);
  const restored = Workspace.restore(Workspace.backup(desk), desk.name);
  const replay = Insights.replay(restored.notes, 0);
  assert.equal(replay.rows.length, 1);
  assert.equal(replay.rows[0].original, 'wait');
  assert.equal(replay.rows[0].match.score, match.score);
});

test('reviews and schedule survive backup, without changing the historic decision or its original ranking', () => {
  const desk = sampleStudio();
  const item = Desk.record(desk, 'wait', 'value', 'Explore', 'Compare conversion', true);
  desk.decisions.push(item);
  const original = Desk.brief(item);
  item.plan = { due: '2026-10-03', owner: 'PM', phase: 'Planned', unit: '%',
    direction: 'At least', target: 20, results: [] };
  desk.ideas[0].days = 4;
  const tomorrow = FollowUp.agenda(desk, '2026-10-02');
  assert.equal(tomorrow.upcoming.length, 1);
  assert.match(tomorrow.changed[0].change, /Rank 1 to 2/);
  assert.equal(FollowUp.agenda(desk, '2026-10-03').due.length, 1);
  const result = { date: '2026-10-04', phase: 'Shipped', actual: 5, action: 'Reconsider', lesson: 'Test another channel.' };
  assert.equal(FollowUp.compare(item.plan, result.actual).met, false);
  assert.equal(FollowUp.compare({ ...item.plan, direction: 'At most' }, result.actual).met, true);
  item.plan.results.push(result);
  item.plan.due = null;
  const restored = Workspace.restore(Workspace.backup(desk), desk.name);
  assert.equal(FollowUp.agenda(restored, '2026-10-05').due.length, 0);
  assert.match(FollowUp.agenda(restored).reconsider[0].change, /15 percentage points below target.*Test another channel/);
  restored.decisions.unshift(Desk.record(restored, 'wait', 'value', 'Defer', 'Wait for demand', true));
  assert.equal(FollowUp.agenda(restored).reconsider.length, 0);
  restored.decisions.shift();
  assert.equal(Desk.brief(restored.decisions[0]), original);
  assert.match(FollowUp.brief(restored.decisions[0]), /15 percentage points below target/);
  assert.equal(Workspace.restore(JSON.stringify({ format: 'decision-desk', version: 1, workspace: sampleStudio() }), desk.name).notes.length, 25);
  item.plan.due = '2026-02-31';
  assert.throws(() => Workspace.validate(desk, desk.name), /decision/);
  item.plan.due = null;
  result.actual = null;
  assert.throws(() => Workspace.validate(desk, desk.name), /decision/);
});

test('a late review of an older decision prompts reconsideration until a newer outcome or decision', () => {
  const desk = sampleStudio();
  const decision = (call, hour) => ({ ...Desk.record(desk, 'wait', 'value', call, 'Pilot', true),
    date: '2026-10-05T' + hour + ':00:00.000Z' });
  const build = decision('Build', '08');
  const defer = decision('Defer', '09');
  desk.decisions = [defer, build];
  const result = { date: '2026-10-05', at: '2026-10-05T10:00:00.000Z', actual: 42,
    action: 'Reconsider', phase: 'Shipped', lesson: 'Send texts earlier.' };
  build.plan = { due: null, owner: 'PM', phase: 'Shipped', unit: '%',
    direction: 'At least', target: 60, results: [result] };
  const copy = Workspace.restore(Workspace.backup(desk), desk.name);
  assert.match(FollowUp.agenda(copy).reconsider[0].change, /18 percentage points below target.*earlier/);
  copy.decisions.unshift(decision('Explore', '11'));
  assert.equal(FollowUp.agenda(copy).reconsider.length, 0);
  defer.plan = { ...build.plan, results: [{ ...result, at: '2026-10-05T11:30:00.000Z', action: 'Keep' }] };
  assert.equal(FollowUp.agenda(desk).reconsider.length, 0);
  result.at = 'invalid';
  assert.throws(() => Workspace.backup(desk), /decision/);
});

test('lower goals compare the actual against a ceiling, including at the boundary', () => {
  const goal = { target: 3, direction: 'At most', unit: 'days' };
  const late = FollowUp.compare(goal, 4);
  assert.equal(late.met, false);
  assert.equal(late.delta, '1 day above target');
  assert.equal(FollowUp.compare(goal, 3).met, true);
  assert.equal(FollowUp.compare({ ...goal, unit: '%' }, 2).delta, '1 percentage point below target');
});

test('imports cannot forge a different last review, an invalid score or stale live links', () => {
  const desk = sampleStudio(), row = desk.notes[22];
  Insights.route(row, 'wait', Insights.reviewer(desk.notes)(row.text, 0.3), 0.3);
  const raw = Workspace.backup(desk);
  for (const edit of [{ target: 'park' }, { score: 1.3 }, { candidate: 'open' }, { at: 'not a timestamp' }]) {
    const input = JSON.parse(raw);
    Object.assign(input.workspace.notes[22].reviews[0], edit);
    assert.throws(() => Workspace.restore(JSON.stringify(input), desk.name), /note/);
  }
  Workspace.remove(desk, 'idea', 'wait');
  assert.equal(row.idea, null);
  assert.equal(row.reviews, undefined);
  assert.doesNotThrow(() => Workspace.backup(desk));
});
