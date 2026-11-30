import test from 'node:test';
import assert from 'node:assert/strict';
import { runValidation, bruteDistribution } from '../scripts/validate.mjs';
import { createRing, wordDistribution, divergence, hiddenEntropyRate } from '../lab/core.mjs';

test('independent exhaustive validation suite', () => {
  const report = runValidation();
  assert.equal(report.status, 'passed');
});

test('four-block reversal differences scale cubically under iid bit flips', () => {
  const labels = [0, 0, 1, 0, 1, 1];
  const clean = createRing({ labels });
  const cleanByWord = new Map(bruteDistribution(clean, 4).map(row => [row.word, row.probability]));
  for (const noise of [0.1, 0.2, 0.4, 0.49]) {
    const noisy = createRing({ labels, noise });
    const actual = new Map(wordDistribution(noisy, 4).map(row => [row.word, row.probability]));
    const attenuation = (1 - 2 * noise) ** 3;
    for (const [word, probability] of actual) {
      const reverse = [...word].reverse().join('');
      const cleanDifference = cleanByWord.get(word) - cleanByWord.get(reverse);
      const noisyDifference = probability - actual.get(reverse);
      assert.ok(Math.abs(noisyDifference - attenuation * cleanDifference) < 3e-14);
    }
  }
});

test('KL and hidden-rate calculations stay finite when probability ratios overflow', () => {
  const d = divergence([
    { word: '01', probability: 1 },
    { word: '10', probability: 1e-320 },
  ]);
  assert.ok(Number.isFinite(d));
  assert.ok(Math.abs(d - 736.827240891) < 1e-8);

  const model = createRing({ labels: [0, 0, 1], p: 0.9, q: 1e-320, stay: 0.1 - 1e-320 });
  const rate = hiddenEntropyRate(model);
  assert.ok(Number.isFinite(rate));
  assert.ok(Math.abs(rate - 663.049692338) < 1e-8);
});

test('extreme-probability fixes retain true infinite support cases', () => {
  assert.equal(divergence([
    { word: '01', probability: 1 },
    { word: '10', probability: 0 },
  ]), Infinity);
  assert.equal(hiddenEntropyRate(createRing({ labels: [0, 0, 1], p: 0.9, q: 0, stay: 0.1 })), Infinity);
});
