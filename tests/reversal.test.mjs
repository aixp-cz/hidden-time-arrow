import test from 'node:test';
import assert from 'node:assert/strict';
import { certifyReversalSymmetry, pairSensorAutomaton, ringAutomaton, sensorAutomaton } from '../lab/reversal.mjs';

test('finds the shortest exact reversal witness in BFS order', () => {
  const result = certifyReversalSymmetry({
    matrices: [
      [[1n, 1n], [0n, 1n]],
      [[1n, 0n], [1n, 1n]],
    ],
    initial: [1n, 0n],
    final: [1n, 0n],
  });
  assert.equal(result.status, 'witness');
  assert.equal(result.witness.word, '01');
  assert.equal(result.witness.forwardNumerator, 2n);
  assert.equal(result.witness.reverseNumerator, 1n);
  assert.equal(result.witness.differenceNumerator, 1n);
  assert.equal(result.witness.denominator, 1n);
});

test('certifies a scalar iid representation by exact reachable-space closure', () => {
  const result = certifyReversalSymmetry({
    matrices: [[[2n]], [[2n]]],
    initial: [1n],
    final: [1n],
    denominatorPerSymbol: 2n,
  });
  assert.equal(result.status, 'certified');
  assert.equal(result.rank, 1);
  assert.ok(result.candidatesExamined < 8);
});

test('rejects non-square or mismatched integer representations', () => {
  assert.throws(() => certifyReversalSymmetry({
    matrices: [[[1n, 0n]], [[0n, 1n]]],
    initial: [1n],
    final: [1n],
  }), /square|dimension/i);
  assert.throws(() => certifyReversalSymmetry({
    matrices: [[[1, 0], [0, 1]], [[1, 0], [0, 1]]],
    initial: [1n, 0n],
    final: [1n, 0n],
  }), /BigInt/i);
});

test('certifies the achiral six-state ring for all word lengths', () => {
  const result = certifyReversalSymmetry(ringAutomaton('000111'));
  assert.equal(result.status, 'certified');
});

test('finds the four-symbol witness in the chiral ring with exact rational counts', () => {
  const result = certifyReversalSymmetry(ringAutomaton('001011'));
  assert.equal(result.status, 'witness');
  assert.equal(result.witness.word, '0010');
  assert.equal(result.witness.reverse, '0100');
  assert.equal(result.witness.denominator, 6n * 20n ** 4n);
});

test('reproduces the fair iid three-input sensor counterexample exactly', () => {
  const result = certifyReversalSymmetry(sensorAutomaton(6));
  assert.equal(result.status, 'witness');
  assert.equal(result.witness.word, '0010');
  assert.equal(result.witness.reverse, '0100');
  assert.equal(result.witness.forwardNumerator, 5n);
  assert.equal(result.witness.reverseNumerator, 6n);
  assert.equal(result.witness.denominator, 64n);
});

test('certifies all 16 two-input Boolean filters by the dimension bound', () => {
  for (let rule = 0; rule < 16; rule += 1) {
    assert.equal(certifyReversalSymmetry(pairSensorAutomaton(rule)).status, 'certified', 'rule ' + rule);
  }
});

test('handles unequal initial and final vectors with signed matrix entries', () => {
  const result = certifyReversalSymmetry({
    matrices: [
      [[1n, 2n], [-1n, 1n]],
      [[2n, -1n], [1n, 1n]],
    ],
    initial: [1n, 2n],
    final: [3n, -1n],
  });
  assert.equal(result.status, 'witness');
  assert.equal(result.witness.word, '01');
  assert.equal(result.witness.forwardNumerator, 1n);
  assert.equal(result.witness.reverseNumerator, 0n);
});

test('certifies one-state commuting weighted series', () => {
  const result = certifyReversalSymmetry({
    matrices: [[[-2n]], [[3n]]],
    initial: [2n],
    final: [3n],
  });
  assert.equal(result.status, 'certified');
});

test('certifies zero initial or final boundary vectors', () => {
  for (const [initial, final] of [
    [[0n, 0n], [1n, 2n]],
    [[1n, 2n], [0n, 0n]],
    [[0n, 0n], [0n, 0n]],
  ]) {
    assert.equal(certifyReversalSymmetry({
      matrices: [[[1n, -1n], [2n, 0n]], [[0n, 1n], [-1n, 2n]]],
      initial,
      final,
    }).status, 'certified');
  }
});

test("does not mutate the caller's matrices", () => {
  const matrices = [[[1n]], [[2n]]];
  certifyReversalSymmetry({ matrices, initial: [1n], final: [1n] });
  assert.deepEqual(matrices, [[[1n]], [[2n]]]);
});

test('exact ring automaton supports rational observation noise', () => {
  const noisy = certifyReversalSymmetry(ringAutomaton('001011', {
    noiseNumerator: 1n,
    noiseDenominator: 5n,
  }));
  assert.equal(noisy.status, 'witness');
  assert.equal(noisy.witness.word.length, 4);

  const randomOutput = certifyReversalSymmetry(ringAutomaton('001011', {
    noiseNumerator: 1n,
    noiseDenominator: 2n,
  }));
  assert.equal(randomOutput.status, 'certified');
});

test('rejects invalid rational observation noise', () => {
  assert.throws(() => ringAutomaton('001011', { noiseNumerator: 2n, noiseDenominator: 1n }), /noise/i);
});

test('finds delayed exact ring witnesses at lengths 6, 7, 14, and 16', () => {
  const cases = [
    ['0001100111', '000110'],
    ['000110011011', '0001100'],
    ['000110001101100011011011', '00110001101100'],
    ['000000001111111000000011111111', '0000000011111110'],
  ];
  for (const [labels, word] of cases) {
    const result = certifyReversalSymmetry(ringAutomaton(labels));
    assert.equal(result.status, 'witness');
    assert.equal(result.witness.word, word);
  }
});
