'use strict';

const { train, evaluate } = require('./docs/engine.js');
const { sampleStudio, cases } = require('./docs/sample.js');

const predict = train(sampleStudio().notes);
for (const cutoff of [0, 0.30, 0.35]) {
  const { rows, correct, wrong, held, precision, coverage } = evaluate(predict, cases, cutoff);
  console.log({ cutoff, correct, wrong, held, precision, coverage });
  for (const row of rows.filter(row => row.outcome === 'Wrong')) {
    console.log('  %s -> %s (expected: %s)', row.text, row.idea, row.expected ?? 'no fit');
  }
}
