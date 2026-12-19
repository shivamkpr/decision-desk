'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Desk = require('../docs/engine.js');
const { sampleStudio, cases } = require('../docs/sample.js');

test('unreviewed feedback and repeat contacts do not inflate reach', () => {
  const board = sampleStudio();
  const first = Desk.rank(board)[0];
  board.notes.push({ ...first.evidence[0], person: ' p01 ' });
  board.notes.push({ ...first.evidence[0], person: 'new', idea: null });
  const updated = Desk.rank(board)[0];
  assert.equal(updated.reach, first.reach);
  assert.equal(updated.score, first.score);
  assert.equal(updated.evidence.length, first.evidence.length + 1);
});

test('effort changes the preferred bet but not reach or the decision record', () => {
  const board = sampleStudio();
  const leader = Desk.rank(board)[0];
  const widest = Desk.rank(board, 'reach')[0];
  assert.notEqual(leader.id, widest.id);
  const saved = Desk.record(board, leader.id, 'value', 'Explore', 'Fewer days to learn', true);
  const text = Desk.brief(saved);
  assert.match(text, /fictional/);
  assert.doesNotMatch(Desk.brief({ ...saved, sample: false }), /fictional/);
  assert.ok(text.includes(leader.evidence[0].text));
  assert.ok(text.includes(widest.title));
  board.ideas.find(i => i.id === leader.id).days = 20;
  assert.equal(Desk.rank(board)[0].id, widest.id);
  assert.equal(Desk.rank(board, 'reach')[0].id, widest.id);
  leader.evidence[0].text = 'Revised note';
  leader.evidence[0].idea = null;
  assert.equal(Desk.brief(saved), text);
});

test('a bet needs evidence and a rationale before it can be recorded', () => {
  const board = sampleStudio();
  const id = board.ideas[0].id;
  assert.throws(() => Desk.record(board, id, 'value', 'Build', '   '), /reason/);
  board.notes = [];
  assert.throws(() => Desk.record(board, id, 'reach', 'Build', 'Fast'), /evidence/);
});

test('only linked examples teach the classifier; no overlap means no suggestion even at zero', () => {
  const note = { idea: null, text: 'Stoneware mug' };
  assert.equal(Desk.suggest(Desk.train([note])('mug'), 0), null);
  note.idea = 'stock';
  const predict = Desk.train([note]);
  assert.equal(Desk.suggest(predict('unrelated'), 0), null);
  assert.equal(Desk.suggest(predict('     '), 0), null);
  const match = predict('MUG mug mug');
  assert.deepEqual(match.shared, ['mug']);
  assert.equal(Desk.suggest(match, match.score), 'stock');
  assert.equal(Desk.suggest(match, match.score + 0.01), null);
});

test('out-of-scope suggestions count as errors, not as abstentions', () => {
  const model = Desk.train([{ idea: 'a', text: 'blue glaze' }]);
  const evaluation = [
    { expected: 'a', text: 'blue glaze' },
    { expected: null, text: 'blue' },
    { expected: 'a', text: 'turquoise' }
  ];
  const result = Desk.evaluate(model, evaluation, 0);
  assert.equal(result.precision, 1 / 2);
  assert.equal(result.coverage, 2 / 3);
  assert.equal(result.held, 1);
  const none = Desk.evaluate(Desk.train([]), evaluation, 0);
  assert.equal(none.precision, null);
  assert.equal(none.coverage, 0);
});

test('a displayed match never rounds a held note up to the cutoff', () => {
  const note = { idea: 'test' };
  for (const [value, display, suggestion] of [
    [0.3371, '33.71%', null], [0.339999, '<34%', null],
    [0.34, '34.00%', 'test'], [0.3425, '34.25%', 'test']
  ]) {
    assert.equal(Desk.similarity(value), display);
    assert.equal(Desk.suggest({ note, score: value }, 0.34), suggestion);
  }
});

test('the published example trades coverage for fewer mistakes on separate notes', () => {
  const notes = sampleStudio().notes;
  const training = new Set(notes.map(note => note.text));
  assert.ok(cases.every(example => !training.has(example.text)));
  const model = Desk.train(notes);
  const current = Desk.evaluate(model, cases, 0.30);
  const stricter = Desk.evaluate(model, cases, 0.35);
  assert.ok(current.rows.some(row => row.text.includes('receipt') && row.outcome === 'Wrong'));
  assert.ok(stricter.wrong < current.wrong);
  assert.ok(stricter.coverage < current.coverage);
  assert.ok(stricter.correct < current.correct);
});
