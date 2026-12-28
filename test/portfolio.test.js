'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Portfolio = require('../docs/portfolio.js');
const Workspace = require('../docs/workspace.js');
const Planner = require('../docs/planner.js');
const FollowUp = require('../docs/followup.js');
const Reminders = require('../docs/reminders.js');
const Search = require('../docs/navigation.js');
const { sampleStudio } = require('../docs/sample.js');
const { deskStore, requireCurrent } = require('../docs/store.js');

const today = '2027-01-04';
const time = today + 'T10:00:00.000Z';
const blank = () => ({ name: 'My desk', ideas: [], notes: [], decisions: [] });
function desk() {
  return { ...blank(), goals: [{ id: 1, name: 'Fewer late pickups', direction: 'At most', target: 4,
    due: today, unit: 'days', readings: [], archived: false }],
  initiatives: [{ id: 2, name: 'Weekend hours', brief: 'Private constraint', owner: 'Lee', goal: 1,
    created: '2026-12-15', archived: false }], preferences: { ...FollowUp.preferences({}), owner: 'Sam', stale: 7 },
  formats: [{ id: 3, name: 'Shift change', interval: 7, prompts: 'Cover the next shift?' }] };
}
const session = { initiative: 2, title: 'Staff sync', format: 'Shift change', interval: 7,
  prompts: 'Cover the next shift?', notes: 'Private roster notes', questions: 'Open question', next: today };
const call = { title: 'Keep Sunday open', reason: 'Demand moved later', owner: 'Lee', option: 'Friday only' };
const action = { title: 'Staff the desk', owner: 'Pat', due: today, link: 0 };
const capture = p => Portfolio.capture(p, session, [call], [action], time);

test('a conversation produces a real decision and linked work without touching rankings or inventing evidence', () => {
  const p = desk();
  const meeting = capture(p);
  const decision = p.decisions[0], task = p.tasks[0];
  assert.deepEqual([p.ideas, p.notes], [[], []]);
  assert.equal(task.meeting, meeting.id);
  assert.equal(decision.meeting, meeting.id);
  assert.equal(task.decision, decision.uid);
  assert.equal(task.initiative, 2);
  assert.equal(FollowUp.latestByIdea(p.decisions).size, 0);
  assert.doesNotMatch(FollowUp.brief(decision, p.tasks), /rank|evidence|undefined/i);
  assert.match(FollowUp.brief(decision, p.tasks), /Friday only.*Staff the desk/s);
  assert.match(FollowUp.dayBrief(p, today), /Keep Sunday open/);
  decision.plan = { owner: 'Lee', phase: 'Planned', due: today, target: 7, unit: 'seats', direction: 'At least', results: [] };
  assert.equal(FollowUp.agenda(p, today).due[0].item, decision);
  const [row] = FollowUp.reviewTasks(p, today);
  const review = Workspace.putTask(p, null, row.task, row.item);
  assert.equal(review.initiative, 2);
  decision.plan.due = null;
  decision.plan.results.push({ date: today, actual: 3, phase: 'Shipped', action: 'Reconsider', lesson: 'Try Fridays' });
  assert.equal(FollowUp.agenda(p, today).reconsider[0].item, decision);
  assert.match(FollowUp.dayBrief(p, today), /To reconsider.*Try Fridays/s);
  assert.equal(Workspace.restore(Workspace.backup(p), p.name).tasks[0].decision, decision.uid);
  Workspace.remove(p, 'decision', 0);
  assert.equal(p.tasks[0].decision, null);
  assert.equal(p.tasks[0].initiative, 2);
  assert.equal(p.tasks[1].meeting, meeting.id);
  assert.doesNotThrow(() => Workspace.validate(p, p.name));
});

test('initiative assignment includes existing ranked work, preserves evidence and follows relinking', () => {
  const p = sampleStudio();
  p.initiatives = [{ ...desk().initiatives[0], id: 90, goal: null }];
  const decision = Workspace.addDecision(p, 'ready', 'value', 'Build', 'Pilot');
  const original = structuredClone(decision.evidence);
  const task = Workspace.putTask(p, null, { ...action, status: 'Open' }, decision);
  Workspace.assignDecision(p, decision, 90);
  assert.equal(task.initiative, 90);
  const copy = Workspace.restore(Workspace.backup(p), p.name);
  Workspace.assignDecision(copy, copy.decisions[0], null);
  assert.equal(copy.tasks[0].initiative, undefined);
  assert.deepEqual(copy.decisions[0].evidence, original);
  assert.equal(copy.tasks[0].decision, decision.uid);
  assert.equal(FollowUp.latestByIdea(copy.decisions).get('ready').item, copy.decisions[0]);
});

test('same-day prep compares actual commitments, goal readings and outcomes; parallel series stay independent', () => {
  const p = desk(), meeting = capture(p);
  const task = p.tasks[0];
  assert.deepEqual(Portfolio.changes(Portfolio.context(p, 2), meeting), []);
  const change = { ...task, owner: 'Sam', due: '2027-01-06', status: 'Blocked', blocker: 'Need keys' };
  Workspace.putTask(p, task.id, change, p.decisions[0], today);
  p.goals[0].readings.push({ id: Workspace.nextId(p), day: today, value: 6, note: 'Weekday report' });
  const decision = Portfolio.decide(p, call, 2, null, time);
  decision.plan = { owner: 'Lee', phase: 'Shipped', due: null, target: 6, unit: 'seats', direction: 'At least',
    results: [{ date: today, actual: 2, phase: 'Shipped', action: 'Stop', lesson: 'Try Saturday' }] };
  const other = Portfolio.capture(p, { ...session, title: 'One-on-one', next: null }, [], [], time);
  const records = Portfolio.context(p, 2);
  const changes = Portfolio.changes(records, meeting, today).join('\n');
  assert.match(changes, /owner: Pat → Sam.*due: 2027-01-04 → 2027-01-06.*Need keys/);
  assert.match(changes, /New to this initiative: Keep Sunday open/);
  assert.match(changes, /Try Saturday/);
  assert.match(changes, /Fewer late pickups: 6 days/);
  assert.deepEqual(Portfolio.changes(records, other), []);
  assert.deepEqual(Portfolio.upcoming(p), [meeting]);
  const done = Workspace.putTask(p, task.id, { ...change, status: 'Done' }, p.decisions[1], today);
  assert.match(Portfolio.changes(Portfolio.context(p, 2), meeting)[0], /Completed/);
  assert.equal(Portfolio.overview(p, today)[0].target.met, false);
  const next = Portfolio.capture(p, { ...session, title: 'STAFF SYNC', next: '2027-01-11' }, [], [], time);
  assert.deepEqual(Portfolio.upcoming(p), [next]);
  Workspace.putTask(p, done.id, { ...change, status: 'Open' }, p.decisions[1], today);
  assert.match(Portfolio.changes(Portfolio.context(p, 2), next)[0], /Reopened/);
  Workspace.remove(p, 'task', task.id);
  assert.match(Portfolio.changes(Portfolio.context(p, 2), meeting)[0], /No longer linked/);
  assert.doesNotThrow(() => Workspace.backup(p));
});

test('meeting prep names removed decisions, even without tasks, and accepts older ID-only snapshots', () => {
  const p = desk();
  const m = Portfolio.capture(p, session, [call], [], time);
  Workspace.assignDecision(p, p.decisions[0], null);
  assert.deepEqual(Portfolio.changes(Portfolio.context(p, 2), m), ['Decision no longer linked: ' + call.title]);
  delete m.decisions[0].title;
  Workspace.remove(p, 'decision', 0);
  const restored = Workspace.restore(Workspace.backup(p), p.name);
  assert.deepEqual(Portfolio.changes(Portfolio.context(restored, 2), restored.meetings[0]),
    ['Decision no longer linked: #' + m.decisions[0].uid]);
});

test('future readings do not claim success, hide a reminder, or replace a real measurement in meeting prep', () => {
  const p = desk(), goal = p.goals[0];
  const add = (day, value) => goal.readings.push({ id: Workspace.nextId(p), day, value, note: '' });
  add('2027-01-01', 8);
  const m = capture(p);
  add(today, 6);
  add('2027-01-05', 2);
  const [row] = Portfolio.overview(p, today);
  assert.equal(row.target.latest.value, 6);
  assert.equal(row.target.met, false);
  assert.equal(row.target.future.value, 2);
  assert.deepEqual(Portfolio.changes(row, m, today), ['Fewer late pickups: 8 days → 6 days · ' + today]);
  const now = new Date(2027, 0, 4, 11);
  assert.deepEqual(Reminders.due(p, now).goals, [goal.name]);
  assert.deepEqual(Reminders.calendarDays(p, '09:00', now)[0].goals, [goal.name]);
  goal.readings.at(-1).day = '9999-12-31';
  assert.throws(() => Workspace.restore(Workspace.backup(p), p.name), /future/);
});

test('ranked reconsideration follows the latest decision or later review, not every historical result', () => {
  const p = sampleStudio();
  p.initiatives = [{ ...desk().initiatives[0], id: 90, goal: null }];
  const old = Workspace.addDecision(p, 'ready', 'value', 'Build', 'Trial');
  Workspace.assignDecision(p, old, 90);
  old.date = '2027-01-01T12:00:00.000Z';
  const result = { date: today, at: time, actual: 8, phase: 'Shipped', action: 'Reconsider', lesson: 'Need a stronger signal' };
  old.plan = { owner: 'Lee', phase: 'Shipped', due: null, target: 4, unit: 'days', direction: 'At most', results: [result] };
  const flagged = () => Portfolio.overview(p, today)[0].flags.some(f => f.startsWith('Reconsider:'));
  assert.ok(flagged());
  const latest = Workspace.addDecision(p, 'ready', 'value', 'Defer', 'Wait');
  Workspace.assignDecision(p, latest, 90);
  latest.date = '2027-01-04T11:00:00.000Z';
  assert.equal(flagged(), false);
  result.at = '2027-01-04T12:00:00.000Z';
  assert.ok(flagged());
  latest.plan = { ...old.plan, results: [{ ...result, at: '2027-01-04T13:00:00.000Z', action: 'Keep' }] };
  assert.equal(flagged(), false);
  assert.equal(FollowUp.agenda(p, today).reconsider.length, 0);
});

test('desk limits reserve unestimated effort, skip work that cannot fit and retain deliberate picks', () => {
  const p = desk();
  Object.assign(p.preferences, { minutes: 60, allowance: 20, focus: 2 });
  const add = (title, estimate, planned) => Workspace.putTask(p, null, { title, owner: 'Sam', status: 'Open', due: today, estimate, planned });
  const large = add('Large', 70, null);
  const small = add('Small', 0, null);
  add('Medium', 41, null);
  const right = add('Exactly fits', 40, null);
  add('No slots left', 1, null);
  assert.deepEqual([...Planner.dayPlan(p, today).picks], [small.id, right.id]);
  large.planned = today;
  assert.deepEqual([...Planner.dayPlan(p, today).picks], [large.id]);
  assert.equal(large.due, today);
});

test('custom escalation and meeting/goal reminders stay consistent across desk views and private exports', () => {
  const p = desk();
  p.preferences.escalate = 1;
  capture(p);
  const t = p.tasks[0];
  Workspace.putTask(p, t.id, { ...t, status: 'Blocked', blocker: 'Waiting' }, p.decisions[0], '2027-01-02');
  const now = new Date(2027, 0, 4, 8);
  const day = Reminders.due(p, now);
  assert.deepEqual(day.standups, [t.title]);
  assert.deepEqual(day.meetings, [session.title]);
  assert.deepEqual(day.goals, [p.goals[0].name]);
  assert.match(FollowUp.dayBrief(p, today), /Raise at standup/);
  assert.match(Portfolio.overview(p, today)[0].flags.join(' '), /Raise at standup/);
  assert.doesNotMatch(Reminders.calendar(p.name, [day], '09:00'), /Staff sync|Fewer late|Pat|Waiting/);
  assert.match(Reminders.calendar(p.name, [day], '09:00', true), /Staff sync/);
  p.goals[0].readings.push({ id: Workspace.nextId(p), value: 3, day: today, note: '' });
  p.initiatives[0].archived = true;
  assert.equal(Reminders.due(p, now).meetings, undefined);
  assert.equal(Reminders.due(p, now).goals, undefined);
  assert.deepEqual(Reminders.due(p, now).standups, [t.title]);
});

test('the same records produce separate personal, team and leadership briefs and are searchable locally', () => {
  const p = desk(), m = capture(p);
  const [row] = Portfolio.overview(p, today);
  const brief = audience => Portfolio.markdown(Portfolio.briefParts(p, row, audience, today, m));
  assert.match(brief('Personal'), /Open question.*Private constraint.*Private roster notes/s);
  assert.match(brief('Team'), /Demand moved later.*Staff the desk.*Pat/s);
  assert.doesNotMatch(brief('Leadership'), /Demand moved later|Private|Open question/);
  assert.doesNotMatch(brief('Team'), /Private|Open question/);
  assert.match(brief('Leadership'), /Not measured/);
  assert.equal(Search.find(p, 'roster').results[0].id, m.id);
  assert.equal(Search.find(p, 'initiative constraint').results[0].id, 2);
  assert.equal(Search.find(p, 'goal pickups').results[0].id, 1);
  assert.equal(Search.find(p, 'Friday only').results[0].id, p.decisions[0].uid);
});

test('only explicit, valid note markers turn into drafts with line-specific exceptions', () => {
  const result = Portfolio.extract('Unmarked choice\n- Decision: Go | Fits | Pat\nAction: Ask\n[ ] Call | Jo | 2027-02-29\n' +
    'Question: Any replies?\nDecision: No reason\nAction: Split | A | 2027-01-04 | Wrong\n- [x] Done\nDecision: Go |  | Pat', 'Me', today);
  assert.deepEqual(result, { calls: [{ title: 'Go', reason: 'Fits', owner: 'Pat' }],
    actions: [{ title: 'Ask', owner: 'Me', due: today }], questions: ['Any replies?'], skipped: [4, 6, 7, 9] });
});

test('restore rejects broken links and invalid settings and clears the expansion for old backups without reusing IDs', () => {
  const p = desk();
  capture(p);
  const copy = Workspace.restore(Workspace.backup(p), p.name);
  assert.deepEqual(copy, p);
  for (const change of [q => q.initiatives[0].goal++, q => q.goals[0].due = '2027-02-29',
    q => q.preferences.focus = 0, q => q.preferences.minutes = 1441, q => q.preferences.escalate = -1,
    q => q.meetings[0].initiative = 999, q => q.meetings[0].open[0].due = 'yesterday', q => q.meetings[0].format = null,
    q => q.decisions[0].evidence = [], q => q.decisions[0].meeting = 888, q => q.tasks[0].initiative = 10,
    q => q.goals[0].readings.push({ id: 44, day: today, value: '100', note: '' }), q => q.formats.push(q.formats[0])]) {
    const data = JSON.parse(Workspace.backup(p));
    change(data.workspace);
    assert.throws(() => Workspace.restore(JSON.stringify(data), p.name), undefined, String(change));
  }
  delete copy.lastId;
  Workspace.remove(copy, 'task', copy.tasks[0].id);
  delete copy.lastId;
  assert.ok(Workspace.nextId(copy) > p.lastId);
  const legacy = Workspace.restore(JSON.stringify({ format: 'decision-desk', version: 4, workspace: blank() }), p.name);
  Workspace.replace(copy, legacy);
  assert.deepEqual(copy, { ...blank(), lastId: p.lastId + 1 });
});

test('meeting save refuses stale context but accepts unrelated work and commits all records together', async () => {
  const store = deskStore(() => ({ own: desk(), sample: sampleStudio(), mode: 'value', active: 'own', cutoff: 0.3 }));
  const previous = Portfolio.context(store.read().own, 2);
  const save = () => store.write(({ own }) => {
    requireCurrent(previous, Portfolio.context(own, 2));
    capture(own);
  });
  await store.write(({ own }) => Workspace.addNotes(own, [{ person: 'P', source: 'Other', text: 'Unrelated' }]));
  await save();
  await assert.rejects(save(), /Another tab/);
  const { own } = store.read();
  assert.deepEqual([own.meetings, own.decisions, own.tasks, own.notes].map(rows => rows.length), [1, 1, 1, 1]);
});

test('unfinished meeting drafts round-trip without commitments and reject unrelated sessions or action links', () => {
  const p = desk();
  p.drafts = [{ id: Workspace.nextId(p), session, base: null, saved: time, extracted: true,
    decisions: [{ ...call, reason: '', measure: '' }], tasks: [{ ...action, due: '', include: false }] }];
  const restored = Workspace.restore(Workspace.backup(p), p.name);
  assert.deepEqual(restored.drafts, p.drafts);
  assert.deepEqual(Portfolio.upcoming(restored), []);
  assert.equal((restored.tasks || []).length + restored.decisions.length, 0);
  const m = capture(restored);
  restored.drafts[0].base = m.id;
  const original = Workspace.backup(restored);
  for (const change of [d => d.tasks[0].link = 1, d => d.tasks[0].due = '2026-02-29',
    d => d.session.title = 'Other series', d => d.base = 999, d => d.extracted = 'true']) {
    const data = JSON.parse(original);
    change(data.workspace.drafts[0]);
    assert.throws(() => Workspace.restore(JSON.stringify(data), p.name), /draft/);
  }
  Workspace.replace(restored, blank());
  assert.equal(restored.drafts, undefined);
});
