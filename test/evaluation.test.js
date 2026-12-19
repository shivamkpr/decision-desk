'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { tune, score } = require('../evaluate.js');
const { sampleStudio, cases } = require('../docs/sample.js');
const Desk = require('../docs/engine.js');

test('select the lowest qualifying cutoff on tuning only, without raising it to hide test mistakes', () => {
  const policy = tune(cases);
  assert.deepEqual(tune(cases), policy);
  const predict = Desk.train(sampleStudio().notes);
  const selected = Desk.evaluate(predict, cases, policy.cutoff);
  assert.ok(selected.precision >= 0.9);
  for (let percent = 0; percent < policy.cutoff * 100; percent++) {
    assert.ok(Desk.evaluate(predict, cases, percent / 100).precision < 0.9);
  }
  const result = score(policy, [
    { text: 'Text me when a seat opens on the waitlist tomorrow', expected: null },
    { text: 'Xylophone', expected: 'ready' }
  ]);
  assert.equal(result.cutoff, policy.cutoff);
  assert.equal(result.wrong, 1);
  assert.equal(result.held, 1);
  assert.equal(result.precision, 0);
  assert.equal(result.coverage, 0.5);
  assert.equal(score(policy, [{ text: 'Xylophone', expected: 'wait' }]).precision, null);
  assert.throws(() => tune([{ text: 'Xylophone', expected: 'move' }]), /No cutoff/);
});

test('reject duplicates across splits, including normalized matches and custom tuning data', () => {
  const policy = tune(cases);
  const example = { text: 'Available stoneware in the studio', expected: 'stock' };
  const duplicate = { text: '  AVAILABLE STONEWARE, in the studio!!', expected: null };
  assert.throws(() => score(policy, [example, duplicate]), /Row 2.*overlap/);
  assert.throws(() => tune([example, duplicate]), /overlap/);
  assert.throws(() => score(tune([example]), [duplicate]), /overlap/);
  assert.throws(() => score(tune([example]), cases), /overlap/);
  for (const note of [sampleStudio().notes[0], sampleStudio().notes.at(-1)]) {
    const copy = [{ text: note.text.toUpperCase(), expected: null }];
    assert.throws(() => tune(copy), /overlap/);
    assert.throws(() => score(policy, copy), /overlap/);
  }
});

test('label errors, modified policies and empty files do not produce metrics', () => {
  const policy = tune(cases);
  const examples = require('../smoke.json');
  for (const bad of [[], [null], [{ text: 'Hello' }], [{ expected: null, text: '   ' }],
    [{ expected: 'unknown', text: 'Wrong label' }]]) {
    assert.throws(() => score(policy, bad), /Row 1|non-empty/);
    assert.throws(() => tune(bad), /Row 1|non-empty/);
  }
  assert.throws(() => score({ ...policy, cutoff: 0.8 }, examples), /policy/);
  assert.throws(() => score({ ...policy, ids: [] }, examples), /policy/);
});

test('the CLI preserves the frozen file and emits reproducible per-case results without quotes', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-eval-'));
  const policy = path.join(directory, 'policy.json');
  t.after(() => {
    fs.rmSync(policy, { force: true });
    fs.rmdirSync(directory);
  });
  const run = (...args) => spawnSync(process.execPath, ['evaluate.js', ...args], {
    cwd: path.resolve(__dirname, '..'), encoding: 'utf8'
  });
  const initial = run('tune', policy);
  assert.equal(initial.status, 0, initial.stderr);
  assert.notEqual(run('tune', policy, 'smoke.json').status, 0);
  const scored = run('test', policy, 'smoke.json');
  assert.equal(scored.status, 0, scored.stderr);
  const report = JSON.parse(scored.stdout);
  assert.equal(report.policy, JSON.parse(initial.stdout).policy);
  assert.equal(report.total, require('../smoke.json').length);
  assert.equal(report.correct + report.wrong + report.held, report.total);
  assert.equal(report.outcomes.length, report.total);
  assert.ok(!scored.stdout.includes(require('../smoke.json')[0].text));
  assert.equal(scored.stdout, run('test', policy, 'smoke.json').stdout);
});
