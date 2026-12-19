'use strict';

const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { train, evaluate } = require('./docs/engine.js');
const { sampleStudio, cases } = require('./docs/sample.js');

const studio = sampleStudio();
const training = studio.notes.filter(note => note.idea);
const labels = new Set([...studio.ideas.map(idea => idea.id), null]);
const predict = train(training);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const model = digest([fs.readFileSync(require.resolve('./docs/engine.js'), 'utf8').replace(/\r\n/g, '\n'), training]);
const rule = 'Maximize coverage at >=90% tuning precision; prefer the lowest whole-percent cutoff.';

function key(text) {
  const words = text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu);
  return words ? digest(words.join(' ')) : null;
}

function check(examples, excluded) {
  if (!Array.isArray(examples) || !examples.length) throw new Error('Supply a non-empty JSON array of examples.');
  const seen = new Set(excluded);
  return examples.map((row, i) => {
    const id = typeof row?.text === 'string' && key(row.text);
    if (!id || !labels.has(row.expected)) {
      throw new Error('Row ' + (i + 1) + ': use text and an expected idea ID or null.');
    }
    if (seen.has(id)) throw new Error('Row ' + (i + 1) + ': duplicate or overlapping example.');
    seen.add(id);
    return id;
  });
}

function metrics({ rows, correct, wrong, held, offered, precision, coverage }) {
  return { total: rows.length, correct, wrong, held, offered, precision, coverage };
}

function tune(examples) {
  const ids = check(examples, studio.notes.map(note => key(note.text)));
  const matches = new Map(examples.map(row => [row.text, predict(row.text)]));
  // Coverage cannot increase as the cutoff rises. The first qualifying point wins.
  for (let percent = 0; percent <= 100; percent++) {
    const cutoff = percent / 100;
    const result = evaluate(text => matches.get(text), examples, cutoff);
    if (result.offered && result.precision >= 0.9) {
      const policy = { version: 1, model, rule, cutoff, tuning: metrics(result), examples: digest(examples), ids };
      return { ...policy, checksum: digest(policy) };
    }
  }
  throw new Error('No cutoff meets the tuning precision floor with at least one suggestion.');
}

function score(frozen, examples) {
  const { checksum, ...policy } = frozen;
  if (checksum !== digest(policy) || policy.version !== 1 || policy.rule !== rule || policy.model !== model ||
      !Number.isFinite(policy.cutoff) || policy.cutoff < 0 || policy.cutoff > 1 || !Array.isArray(policy.ids)) {
    throw new Error('Invalid or incompatible policy. Use the original model and unmodified policy file.');
  }
  const known = [...studio.notes, ...cases].map(row => key(row.text));
  check(examples, [...known, ...policy.ids]);
  const result = evaluate(predict, examples, policy.cutoff);
  return {
    split: 'test', policy: checksum, test: digest(examples), cutoff: policy.cutoff, ...metrics(result),
    outcomes: result.rows.map(({ idea, expected, outcome, match }, i) => ({
      row: i + 1, expected, suggested: idea, outcome, similarity: match.score
    }))
  };
}

function read(path) {
  const raw = fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  try { return JSON.parse(raw); }
  catch { throw new Error('Expected a valid UTF-8 JSON file.'); }
}

function run(args) {
  const [command, policyPath, dataPath] = args;
  if (!args.length) {
    console.log('Fictional tuning examples, not an independent test.');
    for (const cutoff of [0, 0.30, 0.35]) {
      const result = evaluate(predict, cases, cutoff);
      console.log({ cutoff, ...metrics(result) });
      for (const row of result.rows.filter(row => row.outcome === 'Wrong')) {
        console.log('  %s -> %s (expected: %s)', row.text, row.idea, row.expected ?? 'no fit');
      }
    }
  } else if (command === 'tune' && (args.length === 2 || args.length === 3)) {
    const policy = tune(dataPath ? read(dataPath) : cases);
    fs.writeFileSync(policyPath, JSON.stringify(policy, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ split: 'tuning', rule, policy: policy.checksum, cutoff: policy.cutoff, ...policy.tuning }, null, 2));
  } else if (command === 'test' && args.length === 3) {
    console.log(JSON.stringify(score(read(policyPath), read(dataPath)), null, 2));
  } else {
    throw new Error('Usage: node evaluate.js [tune POLICY [TUNING] | test POLICY TEST]');
  }
}

if (require.main === module) {
  try { run(process.argv.slice(2)); }
  catch (error) {
    console.error(error.code === 'EEXIST' ? 'Policy already exists. Use a new filename to preserve it.' : error.message);
    process.exitCode = 1;
  }
}

module.exports = { tune, score };
