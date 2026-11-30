import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRing, wordDistribution } from '../lab/core.mjs';
import { enumerateOutputCounts, firstObservedAsymmetry, inspectAllTwoBitRules } from '../lab/sensor.mjs';
import { certifyReversalSymmetry, pairSensorAutomaton, ringAutomaton, sensorAutomaton } from '../lab/reversal.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asText = value => typeof value === 'bigint' ? value.toString() : value;
const asJson = value => JSON.parse(JSON.stringify(value, (_key, item) => typeof item === 'bigint' ? item.toString() : item));
let protocolChecks = 0;

function protocolCheck(result) {
  protocolChecks += 1;
  assert.ok(result.status === 'certified' || result.status === 'witness');
  assert.ok(Number.isInteger(result.dimension) && result.dimension >= 2);
  assert.ok(result.rank <= result.dimension);
  assert.ok(result.candidatesExamined <= 2 * result.rank + 1);
  if (result.status === 'witness') {
    const w = result.witness;
    assert.equal(w.forwardNumerator - w.reverseNumerator, w.differenceNumerator);
    assert.ok(w.denominator > 0n);
    assert.equal(w.reverse, [...w.word].reverse().join(''));
  } else {
    assert.equal(result.basisWords.length, result.rank);
  }
  return result;
}

function summarize(result) {
  protocolCheck(result);
  return {
    status: result.status,
    dimension: result.dimension,
    rank: result.rank,
    candidatesExamined: result.candidatesExamined,
    ...(result.status === 'witness'
      ? { witness: Object.fromEntries(Object.entries(result.witness).map(([key, value]) => [key, asText(value)])) }
      : { basisWords: result.basisWords }),
  };
}

function multiply(row, matrix) {
  const result = Array(matrix.length).fill(0n);
  for (let i = 0; i < row.length; i += 1) {
    for (let j = 0; j < result.length; j += 1) result[j] += row[i] * matrix[i][j];
  }
  return result;
}

function exactWordProbabilities(automaton, length) {
  const values = [];
  for (let code = 0; code < 2 ** length; code += 1) {
    const word = code.toString(2).padStart(length, '0');
    let row = automaton.initial.slice();
    for (const bit of word) row = multiply(row, automaton.matrices[Number(bit)]);
    values.push({ word, numerator: row.reduce((sum, weight, i) => sum + weight * automaton.final[i], 0n) });
  }
  const denominator = automaton.denominatorOffset * (automaton.denominatorPerSymbol ** BigInt(length));
  return values.map(({ word, numerator }) => ({ word, numerator, denominator }));
}

const smallRingModelChecks = [];
let maxProbabilityError = 0;
for (let n = 3; n <= 8; n += 1) {
  for (let code = 0; code < 2 ** n; code += 1) {
    const labels = code.toString(2).padStart(n, '0');
    const automaton = ringAutomaton(labels);
    const model = createRing({ labels: [...labels].map(Number), p: 0.65, q: 0.25, stay: 0.1, noise: 0 });
    for (let length = 1; length <= 5; length += 1) {
      const exact = exactWordProbabilities(automaton, length);
      const expected = wordDistribution(model, length);
      for (let i = 0; i < exact.length; i += 1) {
        assert.equal(exact[i].word, expected[i].word);
        const probability = Number(exact[i].numerator) / Number(exact[i].denominator);
        maxProbabilityError = Math.max(maxProbabilityError, Math.abs(probability - expected[i].probability));
      }
    }
    smallRingModelChecks.push({ states: n, labels });
  }
}

const pairRules = [];
for (let rule = 0; rule < 16; rule += 1) {
  const result = certifyReversalSymmetry(pairSensorAutomaton(rule));
  assert.equal(result.status, 'certified', 'two-input rule ' + rule);
  pairRules.push({ rule, ...summarize(result) });
}
const directPairAudit = inspectAllTwoBitRules();
assert.equal(directPairAudit.allFullyReversibleByDimensionBound, true);

const sensorRules = [];
const sensorOnsetHistogram = {};
for (let rule = 0; rule < 256; rule += 1) {
  const result = certifyReversalSymmetry(sensorAutomaton(rule));
  const direct = firstObservedAsymmetry(rule, 7);
  const key = direct.firstPositiveLength === null ? 'certified-all-lengths' : String(direct.firstPositiveLength);
  sensorOnsetHistogram[key] = (sensorOnsetHistogram[key] ?? 0) + 1;
  if (direct.firstPositiveLength === null) {
    assert.equal(result.status, 'certified', 'three-input rule ' + rule);
  } else {
    assert.equal(result.status, 'witness', 'three-input rule ' + rule);
    assert.equal(result.witness.word.length, direct.firstPositiveLength);
    assert.equal(result.witness.word, direct.witness.word, 'shortest lexicographic sensor witness for rule ' + rule);
    const counts = new Map(enumerateOutputCounts(rule, direct.firstPositiveLength).map(row => [row.word, BigInt(row.count)]));
    assert.equal(result.witness.forwardNumerator, counts.get(result.witness.word));
    assert.equal(result.witness.reverseNumerator, counts.get(result.witness.reverse));
    assert.equal(result.witness.denominator, 4n * 2n ** BigInt(direct.firstPositiveLength));
  }
  sensorRules.push({ rule, ...summarize(result) });
}

const ringCases = [
  { name: 'default-chiral', labels: '001011', firstPositiveLength: 4 },
  { name: 'mirror-symmetric', labels: '000111', firstPositiveLength: null },
  { name: 'delayed-10-state', labels: '0001100111', firstPositiveLength: 6 },
  { name: 'delayed-12-state', labels: '000110011011', firstPositiveLength: 7 },
  { name: '24-state-extremal', labels: '000110001101100011011011', firstPositiveLength: 14 },
  { name: '30-state-extremal', labels: '000000001111111000000011111111', firstPositiveLength: 16 },
].map(({ name, labels, firstPositiveLength }) => {
  const result = certifyReversalSymmetry(ringAutomaton(labels));
  assert.equal(result.status, firstPositiveLength === null ? 'certified' : 'witness', name);
  if (firstPositiveLength !== null) assert.equal(result.witness.word.length, firstPositiveLength, name);
  return { name, labels, expectedFirstPositiveLength: firstPositiveLength, ...summarize(result) };
});

const noiseCases = [
  { name: 'default-20-percent-noise', labels: '001011', numerator: 1n, denominator: 5n, firstPositiveLength: 4 },
  { name: 'delayed-10-20-percent-noise', labels: '0001100111', numerator: 1n, denominator: 5n, firstPositiveLength: 6 },
  { name: 'delayed-12-20-percent-noise', labels: '000110011011', numerator: 1n, denominator: 5n, firstPositiveLength: 7 },
  { name: 'default-randomized-signal', labels: '001011', numerator: 1n, denominator: 2n, firstPositiveLength: null },
].map(({ name, labels, numerator, denominator, firstPositiveLength }) => {
  const result = certifyReversalSymmetry(ringAutomaton(labels, { noiseNumerator: numerator, noiseDenominator: denominator }));
  assert.equal(result.status, firstPositiveLength === null ? 'certified' : 'witness', name);
  if (firstPositiveLength !== null) assert.equal(result.witness.word.length, firstPositiveLength, name);
  return {
    name,
    labels,
    noise: numerator.toString() + '/' + denominator.toString(),
    expectedFirstPositiveLength: firstPositiveLength,
    ...summarize(result),
  };
});

const sensorExample = certifyReversalSymmetry(sensorAutomaton(6));
assert.equal(sensorExample.status, 'witness');
assert.equal(sensorExample.witness.word, '0010');
assert.equal(sensorExample.witness.reverse, '0100');
assert.equal(sensorExample.witness.forwardNumerator, 5n);
assert.equal(sensorExample.witness.reverseNumerator, 6n);
assert.equal(sensorExample.witness.denominator, 64n);
const exampleCounts = new Map(enumerateOutputCounts(6, 4).map(row => [row.word, BigInt(row.count)]));
assert.equal(exampleCounts.get('0010'), 5n);
assert.equal(exampleCounts.get('0100'), 6n);
const pairDifferenceSum = [...exampleCounts].reduce((sum, [word, count]) => {
  const reverse = [...word].reverse().join('');
  return word <= reverse ? sum + (count > exampleCounts.get(reverse) ? count - exampleCounts.get(reverse) : exampleCounts.get(reverse) - count) : sum;
}, 0n);
const exampleAccuracyNumerator = 32n + pairDifferenceSum / 2n;
assert.equal(exampleAccuracyNumerator, 34n);
assert.ok(maxProbabilityError < 1e-12, 'small-ring automaton must match the floating-point core'); // 0.5 + (sum_w |P(w)-P(wR)|)/4 = 34/64.

const sensorExampleSummary = summarize(sensorExample);
assert.deepEqual(sensorOnsetHistogram, { '4': 84, '5': 12, '6': 4, 'certified-all-lengths': 156 });
assert.equal(protocolChecks, 283);
const result = {
  method: 'Exact BigInt reachable-row-space certification for reversal symmetry; all witness numerators and denominators are integers.',
  theorem: {
    combinedDimension: '2n for an n-state weighted linear representation',
    bound: 'If the reversal-difference series is nonzero, a witness word has length at most 2n-1.',
    proofSketch: 'The reachable row span starts with dimension at most one. It either stabilizes and is closed under both symbol matrices, or grows until full dimension; a nonzero final functional must be detected by a basis word before 2n.',
    reversalRepresentation: 'P(wR)=eta^T M_w^T alpha^T; the combined block representation uses diag(M_b,M_b^T), initial row [alpha,eta^T], and final column [eta,-alpha^T].',
  },
  protocolChecks: {
    allCertificatesHaveDimensionAndRank: protocolChecks === 283,
    protocolCertificatesChecked: protocolChecks,
    exactWitnessDifferences: true,
    commonDenominatorPerLength: true,
    shortestWitnessesComparedToDirectSensorEnumeration: true,
    maxObservedProbabilityErrorAcrossSmallRings: maxProbabilityError,
    smallRingWordDistributionsChecked: smallRingModelChecks.length * 5,
  },
  sensorExample: {
    input: 'fair iid binary X; Y[t+2]=1 iff X[t..t+2] is 001 or 010 (truth table 6)' ,
    countsByWordLexicographicOrder: [...exampleCounts.values()].map(String),
    outputDistribution: enumerateOutputCounts(6, 4).map(row => ({ word: row.word, count: row.count, denominator: row.denominator })),
    witness: sensorExampleSummary.witness,
    divergenceClosedForm: 'ln(27/5)/64',
    bayesAccuracy: { numerator: exampleAccuracyNumerator.toString(), denominator: '64', value: Number(exampleAccuracyNumerator) / 64 },
    widthTwoFilters: {
      all16Certified: true,
      contextStates: 2,
      combinedDimension: 4,
      scannedRules: pairRules,
      directScan: asJson(directPairAudit),
    },
    widthThreeFilters: {
      all256Scanned: true,
      onsetHistogram: sensorOnsetHistogram,
      certifiedAllLengthCount: sensorOnsetHistogram['certified-all-lengths'] ?? 0,
      directBruteForceCrossChecks: sensorRules.length,
      rules: sensorRules,
    },
  },
  rings: {
    smallRingCoreCrossCheck: { labelsChecked: smallRingModelChecks.length, states: '3..8', wordsPerLabeling: 'all words length 1..5', maxAbsoluteProbabilityError: maxProbabilityError },
    exactDefaultAndLongWitnessCases: ringCases,
    exactRationalNoiseCases: noiseCases,
  },
};
const output = JSON.stringify(result, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2) + '\n';
await writeFile(path.join(root, 'results', 'reversal.json'), output);
console.log(JSON.stringify({
  status: 'passed',
  sensorWitness: result.sensorExample.witness,
  widthTwoRulesCertified: pairRules.length,
  widthThreeOnsets: sensorOnsetHistogram,
  rings: ringCases.map(({ name, status, witness }) => ({ name, status, word: witness?.word })),
  noise: noiseCases.map(({ name, status, witness }) => ({ name, status, word: witness?.word })),
  smallRingLabelsChecked: smallRingModelChecks.length,
  maxAbsoluteProbabilityError: maxProbabilityError,
}, null, 2));

if (smallRingModelChecks.length !== 504) throw new Error('smallRingModelChecks failed');
