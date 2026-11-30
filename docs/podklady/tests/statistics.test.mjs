import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords, signedWitness } from '../lab/statistics.mjs';
import { iidWitnessVarianceAudit, calibrateLength } from '../scripts/calibrate.mjs';
import { runModelKnowledgeCheck } from '../scripts/model-knowledge.mjs';
import { createRing, simulate } from '../lab/core.mjs';

test('countWords uses every overlapping block and the requested denominator', () => {
  const raw = countWords('0010010', 4);
  assert.equal(raw.blockCount, 4);
  assert.deepEqual(raw.wordCounts, {
    '0000': 0, '0001': 0, '0010': 2, '0011': 0,
    '0100': 1, '0101': 0, '0110': 0, '0111': 0,
    '1000': 0, '1001': 1, '1010': 0, '1011': 0,
    '1100': 0, '1101': 0, '1110': 0, '1111': 0,
  });
  assert.ok(Math.abs(raw.words.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-15);
});

test('missing reverse words are reported and raw KL may be infinite', () => {
  const raw = countWords('0010', 4);
  assert.equal(raw.rawPlugInD, Infinity);
  assert.equal(raw.rawPlugInInfinite, true);
  assert.equal(raw.smoothedD, Infinity);
  assert.equal(raw.smoothedDInfinite, true);
  assert.equal(raw.missingReversePairs, 1);
  assert.deepEqual(raw.missingReversePairDetails[0], {
    word: '0010', reverse: '0100', observed: '0010', absent: '0100',
  });
  const smoothed = countWords('0010', 4, { pseudocount: 0.5 });
  assert.ok(Number.isFinite(smoothed.smoothedD));
  assert.ok(smoothed.smoothedD > 0);
  assert.equal(smoothed.missingReversePairs, 1);
  assert.ok(Math.abs(smoothed.words.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-15);
});

test('pseudocount zero reproduces the raw plug-in estimate', () => {
  const result = countWords('0010010', 4, { pseudocount: 0 });
  assert.equal(result.rawPlugInD, result.smoothedD);
});

test('signed 0010 versus 0100 witness uses overlapping length-four blocks', () => {
  const result = signedWitness('0010010');
  assert.equal(result.forwardCount, 2);
  assert.equal(result.reverseCount, 1);
  assert.equal(result.blockCount, 4);
  assert.equal(result.signedMean, 0.25);
});

test('fair iid witness autocovariances match exact enumeration', () => {
  const audit = iidWitnessVarianceAudit();
  assert.deepEqual(audit.covarianceByLag, [1/8, -1/32, -1/64, 0, 0]);
  assert.equal(audit.longRunVarianceOfSum, 1/32);
});

test('seeded simulation is reproducible without asserting a random outcome', () => {
  const model = createRing({ labels: [0, 0, 1, 0, 1, 1], noise: 0.2 });
  const first = simulate(model, { length: 256, seed: 987654 });
  const second = simulate(model, { length: 256, seed: 987654 });
  assert.deepEqual(first, second);
});

test('open-record binary pair and triple count differences are boundary terms', () => {
  for (const record of ['001', '011', '0100110010', '1011001011']) {
    const pairs = countWords(record, 2).wordCounts;
    const triples = countWords(record, 3).wordCounts;
    const first = Number(record[0]);
    const last = Number(record.at(-1));
    assert.equal(pairs['01'] - pairs['10'], last - first);
    const first2is00 = record.slice(0, 2) === '00' ? 1 : 0;
    const last2is00 = record.slice(-2) === '00' ? 1 : 0;
    const first2is11 = record.slice(0, 2) === '11' ? 1 : 0;
    const last2is11 = record.slice(-2) === '11' ? 1 : 0;
    assert.equal(triples['001'] - triples['100'], first2is00 - last2is00);
    assert.equal(triples['011'] - triples['110'], last2is11 - first2is11);
  }
  assert.equal(countWords('001', 3).rawPlugInD, Infinity);
});

test('invalid estimator inputs fail clearly', () => {
  assert.throws(() => countWords('0102', 2), TypeError);
  assert.throws(() => countWords('01', 0), RangeError);
  assert.throws(() => countWords('0', 2), RangeError);
  assert.throws(() => countWords('0'.repeat(17), 17), RangeError);
  assert.throws(() => countWords('0101', 2, { pseudocount: -0.1 }), RangeError);
});

test('mutually absent reversal pairs contribute zero, not NaN', () => {
  for (const record of ['0000', '1111', '0000000000']) {
    const result = countWords(record, 4);
    assert.equal(result.rawPlugInD, 0);
    assert.equal(result.rawPlugInInfinite, false);
    assert.equal(result.missingReversePairs, 0);
  }
});

test('known-ring time-symmetric correlations recover only bias magnitude', () => {
  const report = runModelKnowledgeCheck();
  assert.equal(report.status, 'passed');
  assert.ok(Math.abs(report.clusteredResults[2].recoveredAbsBias - 0.4) < 1e-13);
  assert.ok(report.maxAlternatingDistributionDifferenceThroughL8 < 2e-14);
});

test('calibration uses split seeds and the documented finite-sample threshold rank', () => {
  const result = calibrateLength(256, { repetitions: 12, alpha: 0.05 });
  for (const noise of ['0', '0.1', '0.2', '0.3', '0.4']) {
    for (const nullResult of Object.values(result.nullsByNoise[noise])) {
      const [trainFirst, trainLast] = nullResult.seedRanges.calibration;
      const [testFirst, testLast] = nullResult.seedRanges.heldOut;
      assert.ok(trainLast < testFirst || testLast < trainFirst);
      assert.equal(nullResult.thresholdRankOneBased, Math.min(12, Math.ceil(0.95 * 13)));
    }
  }
});
