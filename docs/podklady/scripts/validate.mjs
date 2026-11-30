import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRing, wordDistribution, divergence, blockProfile, hiddenEntropyRate } from '../lab/core.mjs';

const close = (actual, expected, tolerance = 1e-12) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, 'expected ' + actual + ' ~= ' + expected + ' (tol ' + tolerance + ')');
};

function reversed(word) {
  return [...word].reverse().join('');
}

/*
 * Independent path enumerator: enumerate every initial site, every sequence
 * of {-1,0,+1} displacements, and every emitted word. It deliberately does
 * not call the core's transition matrix or forward recursion.
 */
export function bruteDistribution(model, length) {
  const { labels, p, q, stay, noise } = model;
  const n = labels.length;
  const out = new Map(Array.from({ length: 2 ** length }, (_, code) => [
    code.toString(2).padStart(length, '0'), 0,
  ]));
  const moves = [[-1, q], [0, stay], [1, p]];
  for (let start = 0; start < n; start += 1) {
    const walk = (t, state, path, pathProbability) => {
      if (t === length) {
        for (const [word] of out) {
          let emissionProbability = 1;
          for (let k = 0; k < length; k += 1) {
            const same = Number(word[k]) === labels[path[k]];
            emissionProbability *= same ? 1 - noise : noise;
          }
          out.set(word, out.get(word) + pathProbability * emissionProbability / n);
        }
        return;
      }
      for (const [move, probability] of moves) {
        if (probability === 0) continue;
        const next = (state + move + n) % n;
        walk(t + 1, next, [...path, next], pathProbability * probability);
      }
    };
    walk(1, start, [start], 1);
  }
  return [...out].map(([word, probability]) => ({ word, probability }));
}

function canonical(word) {
  return Array.from({ length: word.length }, (_, i) => word.slice(i) + word.slice(0, i)).sort()[0];
}

export function necklaceAudit(maxLength = 6) {
  const rows = [];
  for (let length = 1; length <= maxLength; length += 1) {
    const representatives = new Set();
    for (let code = 0; code < 2 ** length; code += 1) {
      const word = code.toString(2).padStart(length, '0');
      representatives.add(canonical(word));
    }
    const chiral = [...representatives].filter(word => canonical(reversed(word)) !== word);
    rows.push({ length, necklaceCount: representatives.size, chiralCount: chiral.length, chiral });
  }
  return rows;
}


export function firstAsymmetricSpatialFactor(labels) {
  for (let length = 1; length <= labels.length; length += 1) {
    const counts = new Map();
    for (let start = 0; start < labels.length; start += 1) {
      const word = Array.from({ length }, (_, j) => labels[(start + j) % labels.length]).join('');
      counts.set(word, (counts.get(word) || 0) + 1);
    }
    if ([...counts].some(([word, count]) => count !== (counts.get(reversed(word)) || 0))) return length;
  }
  return null;
}

export function bayesReversalAccuracy(distribution) {
  const byWord = new Map(distribution.map(({ word, probability }) => [word, probability]));
  const totalVariation = [...byWord].reduce((sum, [word, probability]) =>
    sum + Math.abs(probability - (byWord.get(reversed(word)) || 0)), 0) / 2;
  return 0.5 + totalVariation / 2;
}

function structuralOnsetAudit(noise = 0, maxSize = 8) {
  const rows = [];
  for (let size = 3; size <= maxSize; size += 1) {
    let checked = 0;
    for (let code = 0; code < 2 ** size; code += 1) {
      const labels = code.toString(2).padStart(size, '0').split('').map(Number);
      const model = createRing({ labels, noise });
      const spatial = firstAsymmetricSpatialFactor(labels);
      let observed = null;
      for (let length = 1; length <= size; length += 1) {
        const dist = wordDistribution(model, length);
        const difference = Math.max(...dist.map(({ word, probability }) => {
          const reverseMass = dist.find(row => row.word === reversed(word)).probability;
          return Math.abs(probability - reverseMass);
        }));
        if (difference > 2e-13) { observed = length; break; }
      }
      assert.equal(observed, spatial, 'structural onset mismatch for labels ' + labels.join(''));
      checked += 1;
    }
    rows.push({ ringSize: size, labelingsChecked: checked });
  }
  return rows;
}

export function runValidation() {
  const labels = [0, 0, 1, 0, 1, 1];
  const model = createRing({ labels });
  const exhaustive = [];
  for (let length = 1; length <= 5; length += 1) {
    const got = wordDistribution(model, length);
    const expected = bruteDistribution(model, length);
    assert.equal(got.length, 2 ** length);
    for (let i = 0; i < got.length; i += 1) {
      assert.equal(got[i].word, expected[i].word);
      close(got[i].probability, expected[i].probability, 2e-14);
    }
    close(got.reduce((sum, x) => sum + x.probability, 0), 1, 2e-14);
    exhaustive.push({ length, words: got.length, maxAbsoluteError: Math.max(...got.map((x, i) => Math.abs(x.probability - expected[i].probability))) });
  }

  const defaultProfile = blockProfile(model, 8);
  for (let i = 1; i < defaultProfile.length; i += 1) {
    assert.ok(defaultProfile[i].raw + 1e-12 >= defaultProfile[i - 1].raw, 'raw D_L must be nondecreasing');
  }
  const hiddenRate = hiddenEntropyRate(model);
  for (const row of defaultProfile) {
    assert.ok(row.raw >= -1e-12);
    assert.ok(row.raw <= (row.length - 1) * hiddenRate + 1e-12, 'data-processing bound');
  }

  const byWord = new Map(wordDistribution(model, 4).map(row => [row.word, row.probability]));
  const pair = {
    forwardWord: '0010',
    reverseWord: '0100',
    pForward: byWord.get('0010'),
    pReverse: byWord.get('0100'),
    pairedContribution: (byWord.get('0010') - byWord.get('0100')) * Math.log(byWord.get('0010') / byWord.get('0100')),
    totalD4: divergence(wordDistribution(model, 4)),
  };
  assert.ok(pair.pForward > pair.pReverse);
  close(pair.pForward, 0.0890625, 2e-14);
  close(pair.pReverse, 0.04589583333333333, 2e-14);
  close(pair.totalD4, 0.11988711366283568, 2e-14);

  const equilibrium = createRing({ labels, p: 0.45, q: 0.45, stay: 0.1 });
  close(hiddenEntropyRate(equilibrium), 0);
  for (const row of blockProfile(equilibrium, 6)) close(row.raw, 0, 2e-14);

  for (const achiralLabels of [[0, 0, 0, 1, 1, 1], [0, 1, 0, 1, 0, 1]]) {
    const achiral = createRing({ labels: achiralLabels });
    for (const row of blockProfile(achiral, 6)) close(row.raw, 0, 2e-14);
  }

  const maximallyNoisy = createRing({ labels, noise: 0.5 });
  for (const row of wordDistribution(maximallyNoisy, 6)) close(row.probability, 1 / 64, 2e-14);
  close(divergence(wordDistribution(maximallyNoisy, 6)), 0, 2e-14);

  const swapped = createRing({ labels, p: 0.25, q: 0.65, stay: 0.1 });
  const originalByWord = new Map(wordDistribution(model, 5).map(row => [row.word, row.probability]));
  for (const row of wordDistribution(swapped, 5)) close(row.probability, originalByWord.get(reversed(row.word)), 2e-14);

  const spatialReverse = createRing({ labels: [...labels].reverse() });
  close(divergence(wordDistribution(spatialReverse, 6)), divergence(wordDistribution(model, 6)), 2e-14);

  const bayes = {
    D2: bayesReversalAccuracy(wordDistribution(model, 2)),
    D3: bayesReversalAccuracy(wordDistribution(model, 3)),
    D4: bayesReversalAccuracy(wordDistribution(model, 4)),
    equilibriumD4: bayesReversalAccuracy(wordDistribution(equilibrium, 4)),
  };
  close(bayes.D2, 0.5, 2e-14);
  close(bayes.D3, 0.5, 2e-14);
  close(bayes.D4, 0.5863333333333333, 2e-14);
  close(bayes.equilibriumD4, 0.5, 2e-14);

  const onsetAudit = structuralOnsetAudit();
  const noisyOnsetAudit = structuralOnsetAudit(0.2, 6);
  const chiralAudit = necklaceAudit();
  assert.ok(chiralAudit.slice(0, 5).every(row => row.chiralCount === 0));
  assert.ok(chiralAudit[5].chiralCount > 0);
  assert.ok(chiralAudit[5].chiral.includes('001011'));

  const noiseScaling = [];
  const cleanByWord = new Map(bruteDistribution(model, 4).map(row => [row.word, row.probability]));
  for (const noise of [0.1, 0.2, 0.4, 0.49]) {
    const noisyByWord = new Map(wordDistribution(createRing({ labels, noise }), 4).map(row => [row.word, row.probability]));
    const attenuation = (1 - 2 * noise) ** 3;
    let maxAbsoluteError = 0;
    for (const [word, probability] of noisyByWord) {
      const reverse = reversed(word);
      const cleanDifference = cleanByWord.get(word) - cleanByWord.get(reverse);
      const noisyDifference = probability - noisyByWord.get(reverse);
      maxAbsoluteError = Math.max(maxAbsoluteError, Math.abs(noisyDifference - attenuation * cleanDifference));
    }
    assert.ok(maxAbsoluteError < 3e-14);
    noiseScaling.push({ epsilon: noise, maxAbsoluteError });
  }

  return {
    status: 'passed',
    independentPathEnumeration: exhaustive,
    defaultProfile: defaultProfile.map(({ length, raw, perTransition }) => ({ length, raw, perTransition: perTransition ?? null })),
    hiddenEntropyRate: hiddenRate,
    noiseScaling,
    handPair: pair,
    bayesReversalAccuracy: bayes,
    structuralOnsetAudit: onsetAudit,
    noisyStructuralOnsetAudit: noisyOnsetAudit,
    necklaceAudit: chiralAudit,
    checks: [
      'all words L=1..5 against exhaustive hidden paths',
      'normalization',
      'nonnegative and nondecreasing raw D_L through L=8',
      'D_L <= (L-1) hidden entropy rate',
      'equilibrium reversibility',
      'achiral necklaces 000111 and 010101',
      'noise=0.5 uniform output',
      'four-symbol differences scale as (1-2epsilon)^3 under iid flips',
      'p/q swap equals temporal reversal',
      'spatial label reversal preserves divergence',
      'binary necklace chirality starts at length 6',
      'structural onset matches first asymmetric cyclic factor for all 504 rings n=3..8 and 120 rings n=3..6 under noise=0.2',
      'equal-prior reversal-classifier accuracy at L=2,3,4 and equilibrium',
    ],
  };
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const report = runValidation();
  const outPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../results/validation.json');
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ status: report.status, output: outPath }) + '\n');
}
