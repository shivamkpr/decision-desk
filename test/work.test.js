'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sampleStudio } = require('../docs/sample.js');
const Workspace = require('../docs/workspace.js');
const Desk = require('../docs/engine.js');
const FollowUp = require('../docs/followup.js');
const Reminders = require('../docs/reminders.js');
const Insights = require('../docs/insights.js');

const today = '2026-03-09';
const inputs = { title: 'Check occupancy', owner: 'Sam', status: 'Open', due: today };
const decision = board => Desk.record(board, 'wait', 'value', 'Explore', 'Run a pilot', true);

test('a task follows one exact decision across reordering, backup, and deleting the original idea', () => {
  const board = sampleStudio();
  const original = decision(board);
  board.decisions.push(original);
  const snapshot = Desk.brief(original);
  const task = Workspace.putTask(board, null, inputs, original);
  const second = decision(board);
  board.decisions.unshift(second);
  Workspace.putTask(board, null, { ...inputs, title: 'Second call' }, second);
  Workspace.remove(board, 'idea', 'wait');
  const copy = Workspace.restore(Workspace.backup(board), board.name);
  assert.equal(Desk.brief(copy.decisions[1]), snapshot);
  assert.match(FollowUp.brief(copy.decisions[1], copy.tasks), /Check occupancy/);
  assert.doesNotMatch(FollowUp.brief(copy.decisions[0], copy.tasks), /Check occupancy/);
  Workspace.remove(copy, 'decision', 1);
  assert.equal(copy.tasks.find(t => t.id === task.id).decision, null);
  assert.equal(copy.tasks[0].decision, copy.decisions[0].uid);
  assert.doesNotThrow(() => Workspace.backup(copy));
});

test('blocked time survives edits, flags only after three calendar days and resets on reopening', () => {
  const board = sampleStudio();
  const blocked = { ...inputs, status: 'Blocked', blocker: 'Waiting on schedule' };
  const task = Workspace.putTask(board, null, blocked, null, '2026-03-05');
  const edit = Workspace.putTask(board, task.id, { ...blocked, owner: 'Pat' }, null, '2026-03-08');
  assert.equal(FollowUp.blockerLabel(edit, '2026-03-08'), 'Blocked 3 days');
  assert.match(FollowUp.blockerLabel(edit, today), /4 days.*standup/);
  Workspace.putTask(board, task.id, { ...edit, status: 'Done' }, null, today);
  const work = FollowUp.workload(board.tasks, today);
  assert.equal(work.open.length, 0);
  assert.equal(work.finished[0].completed, today);
  assert.equal(work.finished[0].blocker, undefined);
  const reopened = Workspace.putTask(board, task.id, blocked, null, today);
  assert.equal(reopened.blockedSince, today);
  assert.equal(reopened.completed, undefined);
  assert.doesNotThrow(() => Workspace.validate(board, board.name));
});

test('daily brief separates open work, blockers, completed tasks and actual outcomes', () => {
  const board = sampleStudio();
  const item = decision(board);
  item.plan = { owner: 'PM', phase: 'Shipped', due: today, direction: 'At least', target: 60, unit: '%',
    results: [{ date: today, actual: 42, action: 'Reconsider', phase: 'Shipped', lesson: 'Try earlier.' }] };
  board.decisions.push(item);
  const put = (title, due, fields) => Workspace.putTask(board, null, { ...inputs, title, due, ...fields }, item, today);
  put('Next task', '2026-03-10');
  put('Needs help', '2026-03-01', { status: 'Blocked', blocker: 'No reply' });
  put('Overdue task', '2026-03-08');
  put('Check [late] seats', today);
  put('Done task', today, { status: 'Done' });
  const brief = FollowUp.dayBrief(board, today);
  assert.equal((brief.match(/Needs help/g) || []).length, 1);
  assert.match(brief, /Completed today\n\n- Done task/);
  assert.match(brief, /Overdue\n\n- Overdue task/);
  assert.ok(brief.includes('Check \\[late\\] seats'));
  assert.match(brief, /Coming up\n\n- Next task/);
  assert.match(brief, /42% vs At least 60%.*Reconsider/);
  assert.match(brief, /Reviews due/);
  assert.doesNotMatch(brief, /P01|nobody told me/);
  assert.equal(FollowUp.workload(board.tasks, '2026-03-10').finished.length, 0);
});

test('legacy restores clear newer tasks, keep the ID watermark and reject broken task links', () => {
  const board = sampleStudio();
  const original = decision(board);
  board.decisions.push(original);
  const task = Workspace.putTask(board, null, inputs, original);
  const raw = Workspace.backup(board);
  for (const fields of [{ decision: 9999 }, { due: '2026-02-31' }, { owner: ' ' }, { status: 'Done' },
    { status: 'Blocked', blocker: 'No response' }, { completed: today }, { id: 0 }, { id: 99999 }]) {
    const data = JSON.parse(raw);
    Object.assign(data.workspace.tasks[0], fields);
    assert.throws(() => Workspace.restore(JSON.stringify(data), board.name));
  }
  const old = JSON.stringify({ format: 'decision-desk', version: 2, workspace: sampleStudio() });
  Workspace.replace(board, Workspace.restore(old, board.name));
  assert.equal(FollowUp.workload(board.tasks).open.length, 0);
  assert.ok(Workspace.putTask(board, null, inputs).id > task.id);
});

test('reminders group outstanding work and flag old blockers once without moving deadlines', () => {
  const board = sampleStudio();
  const add = (title, due, since) => Workspace.putTask(board, null,
    { ...inputs, title, due, status: 'Blocked', blocker: 'No reply' }, null, since);
  add('Due and blocked', '2026-03-07', '2026-03-05');
  add('Future deadline', '2026-03-13', '2026-03-06');
  Workspace.putTask(board, null, inputs);
  Workspace.putTask(board, null, { ...inputs, title: 'Done', status: 'Done' });
  board.decisions.push({ title: 'Open check', plan: { due: today } },
    { title: 'Closed check', plan: { due: null } }, { title: 'No plan' });
  const before = structuredClone(board);
  const now = new Date(2026, 2, 9, 8, 59);
  const first = Reminders.due(board, now);
  assert.deepEqual(first, { date: today, tasks: ['Check occupancy'], reviews: ['Open check'], standups: ['Due and blocked'] });
  const days = Reminders.calendarDays(board, '09:00', now);
  assert.deepEqual(days.map(day => day.date), [today, '2026-03-10', '2026-03-13']);
  assert.deepEqual(days[1].standups, ['Future deadline']);
  assert.deepEqual(days[2].tasks, ['Future deadline']);
  const rolled = Reminders.calendarDays(board, '08:59', now);
  assert.deepEqual(rolled.map(day => day.date), ['2026-03-10', '2026-03-13']);
  assert.equal(rolled[0].standups.length, 2);
  assert.deepEqual(board, before);
});

test('calendar files use local slots, UTC stamps and private summaries; titles are opt-in and folded by byte', () => {
  const now = new Date(2026, 11, 31, 22);
  const task = { ...inputs, title: 'Clay, glaze; A\\B ' + '雪'.repeat(30), due: '2026-12-31' };
  const board = { name: 'My desk', tasks: [task], decisions: [
    { title: 'Decision', reason: 'Internal rationale', plan: { due: '2027-01-01' }, evidence: [{ text: 'Member quote' }] }
  ] };
  const days = Reminders.calendarDays(board, '08:05', now);
  const file = Reminders.calendar(board.name, days, '08:05', false, now);
  assert.match(file, /DTSTART:20270101T080500\r\n/);
  assert.ok(file.includes('DTSTAMP:' + now.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'));
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 1);
  assert.match(file, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:PT0S/);
  assert.match(file, /1 task · 1 review/);
  assert.doesNotMatch(file, /Clay|Member quote|rationale|Sam|ATTENDEE/);
  const detailed = Reminders.calendar(board.name, days, '08:05', true, now);
  assert.ok(detailed.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  const unfolded = detailed.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('Task: Clay\\, glaze\\; A\\\\B ' + '雪'.repeat(30)));
  assert.ok(unfolded.includes('\\nReview: Decision'));
  assert.doesNotMatch(unfolded, /Member quote|rationale|Sam/);
  assert.throws(() => Reminders.calendarDays(board, '24:00', now), /time/);
  assert.throws(() => Reminders.calendar(board.name, [], '09:00'), /No tasks/);
});

test('inbox search combines source, normalized words, people and current idea titles', () => {
  const { notes, ideas } = sampleStudio();
  const search = (query, source) => Insights.search(notes, ideas, query, source).map(n => n.id);
  assert.deepEqual(search('p01  HOURS'), []);
  assert.deepEqual(search('P01, seat!', 'Support'), [5]);
  assert.deepEqual(search('  p01  TEXT  '), [1, 5]);
  assert.deepEqual(search('P17', 'Interview'), []);
  assert.deepEqual(search('P17'), [23]);
  assert.equal(search('').length, notes.length);
});

test('capacity optimizes the mix, not the first idea that fits, and counts shared members once', () => {
  const board = sampleStudio();
  const ranked = Desk.rank(board);
  const weights = new Map(ranked.map(i => [i.id, i.id === 'ready' ? 0 : 100]));
  const plan = Insights.plan(ranked, 5, weights);
  assert.deepEqual(plan.picks.map(i => i.id), ['wait', 'stock']);
  assert.equal(plan.points, 18);
  assert.equal(plan.days, 4);
  assert.equal(plan.members, 6);
  weights.set('wait', 80);
  const alternative = Insights.plan(ranked, 5, weights);
  assert.deepEqual(alternative.picks.map(i => i.id), ['move']);
  assert.match(FollowUp.capacityBrief(board, ranked, 5, weights, alternative), /In plan: Let members reschedule/);
  assert.deepEqual(Desk.rank(board), ranked);
  assert.equal(Insights.plan(ranked, 1).picks.length, 0);
  for (const budget of [NaN, 0, 3.1, 366]) assert.throws(() => Insights.plan(ranked, budget));
});

test('the plan matches exhaustive selection across budgets, confidence levels and excluded ideas', () => {
  const ranked = Desk.rank(sampleStudio());
  const sets = ranked.reduce((all, idea) => all.concat(all.map(set => [...set, idea])), [[]]);
  for (const mix of [[100, 100, 100, 100, 100], [50, 80, 0, 80, 50], [0, 0, 0, 0, 0]]) {
    const weights = new Map(ranked.map((idea, i) => [idea.id, mix[i]]));
    const scores = sets.map(set => ({
      days: set.reduce((sum, i) => sum + i.days, 0),
      points: set.reduce((sum, i) => sum + i.reach * i.impact * weights.get(i.id), 0) / 100
    })).sort((a, b) => b.points - a.points || a.days - b.days);
    for (let budget = 1; budget <= 20; budget++) {
      const expected = scores.find(s => s.days <= budget);
      const { days, points, picks } = Insights.plan(ranked, budget, weights);
      assert.deepEqual({ days, points }, expected);
      assert.equal(new Set(picks).size, picks.length);
      assert.ok(picks.every(idea => weights.get(idea.id)));
    }
  }
});

test('label-first preview freezes all predictions before linking and separates later corrections', () => {
  const board = sampleStudio();
  const text = 'I need a receipt for the workshop fee, not a refund.';
  Workspace.addNotes(board, ['Q1', 'Q2'].map(person => ({ person, source: 'Survey', text })));
  const first = board.notes[0], second = board.notes[1];
  const choices = new Map([[first.id, 'park'], [second.id, 'move']]);
  const before = Workspace.backup(board);
  const drafts = Insights.stageLabels(board.notes, choices, 0.3);
  assert.equal(Workspace.backup(board), before);
  assert.deepEqual(drafts.map(n => n.reviews[0].candidate), ['split', 'split']);
  board.notes.splice(0, 2, ...drafts);
  Insights.route(drafts[1], 'split', null, 0.3);
  Insights.route(board.notes.find(Insights.pending), 'park', null, 0.3);
  const restored = Workspace.restore(Workspace.backup(board), board.name);
  const all = Insights.replay(restored.notes, 0.3);
  const subset = Insights.replay(restored.notes, 0.3, true);
  assert.equal(all.rows.length, 3);
  assert.equal(all.correct, 1);
  assert.equal(subset.rows.length, 2);
  assert.equal(subset.wrong, 2);
  assert.equal(subset.rows[0].expected, null);
  assert.equal(subset.rows[1].expected, 'move');
  assert.throws(() => Insights.stageLabels(board.notes, choices, 0.3), /first-time/);
  const corrupt = JSON.parse(Workspace.backup(board));
  corrupt.workspace.notes[1].reviews[1].labelFirst = true;
  assert.throws(() => Workspace.restore(JSON.stringify(corrupt), board.name), /note/);
});
