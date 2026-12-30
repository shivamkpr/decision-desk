'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Search = require('../docs/navigation.js');
const { sampleStudio } = require('../docs/sample.js');

test('global search covers tasks, evidence, decisions, ideas and saved views without changing them', () => {
  const desk = sampleStudio();
  desk.tasks = [{ id: 501, title: 'Check pickup', owner: 'Lee', status: 'Blocked',
    due: '2026-12-28', blocker: 'Waiting on kiln log' }];
  desk.decisions = [{ uid: 502, date: '2026-12-28T00:00:00.000Z', title: 'Pilot pickup',
    call: 'Explore', reason: 'Validate the log', measure: 'Pickup time' }];
  desk.views = [{ id: 503, name: 'My waiting list', filters: { scope: 'all', status: 'blocked', owner: 'Lee' } }];
  const original = structuredClone(desk);
  assert.equal(Search.find(desk, 'LEE kiln').results[0].id, 501);
  assert.equal(Search.find(desk, 'decision validate').results[0].id, 502);
  assert.equal(Search.find(desk, 'saved waiting').results[0].id, 503);
  assert.ok(Search.find(desk, 'P01').results.some(row => row.kind === 'Feedback'));
  assert.ok(Search.find(desk, 'idea reschedule').results.some(row => row.kind === 'Idea'));
  assert.equal(Search.find(desk, 'no-matching-phrase').total, 0);
  assert.deepEqual(desk, original);
});

test('bounded results keep every type discoverable, with honest total counts and complete commands', () => {
  const desk = { ideas: [], notes: [], decisions: [], tasks: [] };
  for (let id = 1; id <= 100; id++) desk.tasks.push({ id, title: 'Task ' + id, owner: 'Me', status: 'Open', due: '2026-12-28' });
  desk.notes.push({ id: 201, text: 'Task evidence', person: 'M1', source: 'Survey' });
  const commands = [{ id: 'weekly', title: 'Weekly review', detail: 'Last seven days', page: 'weekly' }];
  const all = Search.find(desk, '', commands);
  assert.equal(all.total, 102);
  assert.equal(all.results.length, 10);
  assert.ok(all.results.some(row => row.kind === 'Feedback'));
  assert.equal(Search.find(desk, 'task 100').results[0].id, 100);
  assert.equal(Search.find(desk, 'weekly', commands).results[0].page, 'weekly');
  assert.equal(Search.find({ ideas: [], notes: [], decisions: [] }, 'task').total, 0);
});

test('browser scripts parse together in the declared order without unresolved pure-module globals', () => {
  const root = path.join(__dirname, '..', 'docs');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sources = [...html.matchAll(/<script defer src="([^"]+)"/g)].map(match => match[1]);
  const context = vm.createContext({ structuredClone, console });
  for (const name of sources.filter(name => name !== 'app.js')) {
    vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), context, { filename: name });
  }
  assert.equal(vm.runInContext('Workspace.backup(sampleStudio()).includes(\'"version":7\')', context), true);
  assert.equal(vm.runInContext('typeof weeklyReview + " " + typeof searchDialog', context), 'function function');
  for (const match of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) {
    assert.equal(fs.existsSync(path.join(root, match[1])), true);
  }
});
