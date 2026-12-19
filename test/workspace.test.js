'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Workspace = require('../docs/workspace.js');
const feedbackRows = require('../docs/feedback.js');
const Desk = require('../docs/engine.js');
const { sampleStudio } = require('../docs/sample.js');

const parse = input => feedbackRows(input, Workspace);
function withDecision() {
  const board = sampleStudio();
  board.decisions.push(Desk.record(board, 'wait', 'value', 'Explore', 'Try one class', true));
  return board;
}

test('restoring a single workspace keeps past decisions independent of the live backlog', () => {
  const desk = withDecision();
  const brief = Desk.brief(desk.decisions[0]);
  const linked = desk.notes.filter(note => note.idea === 'wait');
  linked[0].text = 'Revised';
  Workspace.remove(desk, 'note', linked[1].id);
  Workspace.remove(desk, 'idea', 'wait');
  const copy = Workspace.restore(Workspace.backup(desk), desk.name);
  assert.deepEqual(copy, desk);
  assert.equal(Desk.brief(copy.decisions[0]), brief);
  assert.equal(copy.notes.filter(note => !note.idea).length, 3 + linked.length - 1);
  Workspace.remove(copy, 'decision', 0);
  assert.equal(copy.decisions.length, 0);
  assert.deepEqual(copy.notes, desk.notes);
});

test('wrong workspace, bad IDs, links, fields and inconsistent snapshots are rejected before restore', () => {
  const raw = Workspace.backup(withDecision());
  assert.throws(() => Workspace.restore(raw, 'My desk'), /My desk/);
  assert.throws(() => Workspace.restore('not JSON', 'Kiln Club'), /JSON/);
  assert.throws(() => Workspace.restore('{"version":2}', 'Kiln Club'), /Unsupported/);
  for (const change of [
    p => p.notes.push(p.notes[0]), p => { p.ideas[1].id = 'wait'; },
    p => { p.ideas[1].id = 'park'; }, p => { p.notes[1].idea = 'missing'; },
    p => { p.ideas[0].days = 0; }, p => { p.notes[0].parked = true; },
    p => { p.notes[0].source = 'unknown'; }, p => { p.notes[0].person = '   '; },
    p => { p.notes[0].text = 'A'.repeat(601); }, p => { p.lastId = 3; },
    p => { p.decisions[0].date = '2025-02-30T12:00:00.000Z'; },
    p => { p.decisions[0].evidence[1].idea = 'move'; },
    p => { p.decisions[0].sample = false; }, p => { p.decisions[0].score++; },
    p => { p.decisions[0].reach++; }, p => { p.decisions[0].alternative.score = -1; },
    p => { p.decisions[0].alternative.score = 36; }, p => { p.decisions[0].rank = 2; }
  ]) {
    const data = JSON.parse(raw);
    change(data.workspace);
    assert.throws(() => Workspace.restore(JSON.stringify(data), 'Kiln Club'), undefined, String(change));
  }
});

test('the best alternative may tie on score even when the tiebreaker changes rank', () => {
  const desk = sampleStudio();
  desk.ideas.find(idea => idea.id === 'move').days = 3;
  for (const id of ['move', 'wait']) {
    desk.decisions.push(Desk.record(desk, id, 'value', 'Explore', 'Compare tied options', true));
  }
  const copy = Workspace.restore(Workspace.backup(desk), desk.name);
  assert.deepEqual(copy.decisions.map(item => item.rank), [1, 2]);
  assert.ok(copy.decisions.every(item => item.score === item.alternative.score));
});

test('an exhausted ID space cannot be imported or survive a workspace reset', () => {
  const desk = { name: 'My desk', ideas: [], notes: [], decisions: [], lastId: 999_999_999_999_999 };
  assert.throws(() => Workspace.restore(Workspace.backup(desk), desk.name), /new IDs/);
  Workspace.replace(desk, { name: desk.name, ideas: [], notes: [], decisions: [] });
  Workspace.addNotes(desk, parse('M1,Survey,One class'));
  assert.equal(Workspace.restore(Workspace.backup(desk), desk.name).notes.length, 1);
});

test('deleting the newest entries and restoring an older backup do not recycle their IDs', () => {
  const desk = sampleStudio();
  const original = sampleStudio();
  const id = 'idea-' + Workspace.nextId(desk);
  desk.ideas.push({ ...desk.ideas[0], title: 'Another idea', id });
  Workspace.remove(desk, 'idea', id);
  assert.notEqual('idea-' + Workspace.nextId(desk), id);
  const row = parse('P4,other,One more kiln');
  Workspace.addNotes(desk, row);
  const last = desk.notes[0].id;
  Workspace.remove(desk, 'note', last);
  Workspace.replace(desk, original);
  Workspace.addNotes(desk, row);
  assert.ok(desk.notes[0].id > last);
});

test('spreadsheet paste and quoted CSV keep order, repeat contacts and leave every link unconfirmed', () => {
  const desk = sampleStudio();
  const rows = parse('\uFEFFperson,source,text\r\nX1,survey,"A comma, a ""quote""\r\nand more"\r\nX1,Support,Second');
  assert.deepEqual(rows, parse('X1\tSurvey\t"A comma, a ""quote""\nand more"\nX1\tSupport\tSecond\n'));
  const oldRank = Desk.rank(desk);
  Workspace.addNotes(desk, rows);
  assert.equal(desk.notes[0].text, 'A comma, a "quote"\nand more');
  assert.equal(desk.notes[1].text, 'Second');
  assert.deepEqual(Desk.rank(desk), oldRank);
  assert.ok(desk.notes.slice(0, 2).every(note => note.idea === null));
});

test('a bad row rejects the entire batch and identifies the physical line after a multiline comment', () => {
  const desk = sampleStudio();
  const prefix = 'person,source,text\nP1,Survey,"good\nrecord"\n';
  for (const bad of ['P2,other', 'P2,other,not,quoted', 'P2,other,"partial', 'P2,other,"a"b',
    ',Other,hello', 'P2,Review,hello', 'P2,Interview,   ', 'P2,Support,' + 'x'.repeat(601)]) {
    assert.throws(() => Workspace.addNotes(desk, parse(prefix + bad)), /Line 4/);
  }
  assert.deepEqual(desk, sampleStudio());
  assert.throws(() => parse('person,source,text\n'), /at least one/);
  assert.throws(() => parse('P1,survey,Yes\n'.repeat(501)), /500/);
});
