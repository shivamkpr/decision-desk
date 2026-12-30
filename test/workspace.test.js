'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Workspace = require('../docs/workspace.js');
const feedbackRows = require('../docs/feedback.js');
const Desk = require('../docs/engine.js');
const { sampleStudio } = require('../docs/sample.js');
const Planner = require('../docs/planner.js');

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

test('backups preserve saved views and legacy backups through version 6 remain valid', () => {
  const desk = sampleStudio();
  const filters = { scope: 'today', owner: 'Sam', query: '  log  ', priority: '1', sort: 'due' };
  const view = Workspace.putView(desk, null, '  Morning plan  ', filters);
  assert.equal(view.name, 'Morning plan');
  assert.deepEqual(view.filters, Planner.normalizeFilters(filters));
  assert.equal(filters.query, '  log  ');
  const backup = Workspace.backup(desk);
  assert.equal(JSON.parse(backup).version, 7);
  const copy = Workspace.restore(backup, desk.name);
  assert.deepEqual(copy, desk);
  const updated = Workspace.putView(copy, view.id, 'Review later', { status: 'done', scope: 'week' });
  assert.equal(updated.id, view.id);
  assert.equal(copy.views.length, 1);
  assert.deepEqual(updated.filters, Planner.normalizeFilters({ status: 'done', scope: 'week' }));
  assert.equal(copy.lastId, desk.lastId);
  const legacy = sampleStudio();
  Workspace.putTask(legacy, null, { title: 'Legacy task', owner: 'Sam', due: '2026-03-09', status: 'Open' });
  for (const version of [1, 2, 3, 4, 5, 6]) {
    assert.deepEqual(Workspace.restore(JSON.stringify({ format: 'decision-desk', version, workspace: legacy }), legacy.name), legacy);
  }
  for (const version of [0, 8, '7']) {
    assert.throws(() => Workspace.restore(JSON.stringify({ format: 'decision-desk', version, workspace: legacy }), legacy.name),
      /version 1, 2, 3, 4, 5, 6 or 7/);
  }
});

test('saved view deletion, older restores and resets preserve a shared non-recycling ID watermark', () => {
  const desk = sampleStudio();
  const original = Workspace.backup(desk);
  const first = Workspace.putView(desk, null, 'First', {});
  const second = Workspace.putView(desk, null, 'Second', {});
  Workspace.removeView(desk, second.id);
  assert.deepEqual(desk.views, [first]);
  assert.throws(() => Workspace.removeView(desk, second.id), /no longer exists/);
  assert.throws(() => Workspace.putView(desk, second.id, 'Not an update', {}), /no longer exists/);
  const third = Workspace.putView(desk, null, 'Third', {});
  assert.ok(third.id > second.id);
  Workspace.replace(desk, Workspace.restore(original, desk.name));
  assert.equal(Object.hasOwn(desk, 'views'), false);
  const fourth = Workspace.putView(desk, null, 'Fourth', {});
  assert.ok(fourth.id > third.id);
  delete desk.lastId;
  Workspace.removeView(desk, fourth.id);
  assert.equal(desk.lastId, fourth.id);
  const task = Workspace.putTask(desk, null, { title: 'Task after view', owner: 'Sam', due: '2026-03-09', status: 'Open' });
  assert.ok(task.id > fourth.id);
  Workspace.putView(desk, null, 'Reset me', {});
  const watermark = desk.lastId;
  Workspace.replace(desk, sampleStudio());
  assert.equal(Object.hasOwn(desk, 'views'), false);
  assert.ok(Workspace.putView(desk, null, 'After reset', {}).id > watermark);
  const imported = sampleStudio();
  imported.views = [{ id: 700, name: 'High ID', filters: Planner.normalizeFilters() }];
  assert.ok(Workspace.putView(imported, null, 'New view', {}).id > 700);
});

test('saved view conflicts, invalid names, filters and limits fail without mutating the project', () => {
  const desk = sampleStudio();
  const first = Workspace.putView(desk, null, 'Morning', {});
  const other = Workspace.putView(desk, null, 'Evening', {});
  for (const [id, name, filters] of [
    [null, ' morning ', {}], [other.id, 'MORNING', {}], [99999, 'Unknown update', {}],
    [null, '', {}], [null, '  ', {}], [null, 'Name\nline', {}], [null, '\nName', {}],
    [null, 'x'.repeat(49), {}], [null, 1, {}], [null, 'Invalid filters', { scope: 'monthly' }],
    [null, 'Extra filters', { constructor: {} }]
  ]) {
    const before = structuredClone(desk);
    assert.throws(() => Workspace.putView(desk, id, name, filters));
    assert.deepEqual(desk, before);
  }
  Workspace.putView(desk, first.id, 'MORNING', {});
  for (let index = 2; index < 20; index++) Workspace.putView(desk, null, 'View ' + index, {});
  const before = structuredClone(desk);
  assert.throws(() => Workspace.putView(desk, null, 'Over limit', {}), /20 views/);
  assert.deepEqual(desk, before);
  assert.doesNotThrow(() => Workspace.putView(desk, first.id, 'Changed at limit', {}));
  Workspace.removeView(desk, first.id);
  assert.doesNotThrow(() => Workspace.putView(desk, null, 'Now room', {}));
});

test('external saved views reject duplicate names, IDs, malformed filters and prototype keys', () => {
  const desk = sampleStudio();
  Workspace.putView(desk, null, 'Morning', {});
  const raw = Workspace.backup(desk);
  for (const change of [
    p => { p.views = {}; }, p => { p.views = null; }, p => { p.views = [null]; },
    p => { p.views[0].id = 0; }, p => { p.views[0].id = 1.5; },
    p => { p.views[0].id = p.lastId + 1; }, p => { p.views[0].name = ' Morning'; },
    p => { p.views[0].name = 'Morning\nplan'; }, p => { p.views[0].name = 'x'.repeat(49); },
    p => { p.views[0].extra = true; }, p => { delete p.views[0].filters; },
    p => { p.views[0].filters = null; }, p => { p.views[0].filters = []; },
    p => { p.views[0].filters = {}; }, p => { p.views[0].filters.scope = 'month'; },
    p => { p.views[0].filters.query = ' untrimmed '; }, p => { p.views[0].filters.status = 'all'; },
    p => { p.views[0].filters.priority = 2; }, p => { p.views[0].filters.sort = 'latest'; },
    p => { p.views[0].filters.extra = true; }, p => { p.views[0].filters.constructor = {}; },
    p => { Object.defineProperty(p.views[0].filters, '__proto__', { value: {}, enumerable: true }); },
    p => { p.views.push({ ...p.views[0], name: 'Different' }); },
    p => { p.views.push({ ...p.views[0], id: ++p.lastId, name: 'MORNING' }); },
    p => { p.views = Array.from({ length: 21 }, (_, i) => ({ ...p.views[0], id: ++p.lastId, name: 'View ' + i })); }
  ]) {
    const copy = JSON.parse(raw);
    change(copy.workspace);
    assert.throws(() => Workspace.restore(JSON.stringify(copy), desk.name), undefined, String(change));
  }
  const imported = JSON.parse(raw).workspace;
  imported.views[0].name = '__proto__';
  assert.doesNotThrow(() => Workspace.validate(imported, imported.name));
  assert.equal({}.scope, undefined);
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
