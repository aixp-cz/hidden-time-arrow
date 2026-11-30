import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { createRing, divergence, wordDistribution } from '../lab/core.mjs';
import { exactWordProbability, structuralOnset } from '../lab/exact.mjs';

/** FKM necklace generation with balance pruning; yields one canonical necklace at a time. */
export function* balancedNecklaces(states) {
  if (!Number.isInteger(states) || states < 4 || states > 30 || states % 2) {
    throw new RangeError('states must be even and in [4, 30]');
  }
  const targetOnes = states / 2;
  const a = Array(states + 1).fill(0);
  function* visit(t, period, ones) {
    if (ones > targetOnes || ones + states - t + 1 < targetOnes) return;
    if (t > states) {
      if (states % period === 0 && ones === targetOnes) yield a.slice(1).join('');
      return;
    }
    const base = a[t - period];
    a[t] = base;
    yield* visit(t + 1, period, ones + base);
    for (let bit = base + 1; bit <= 1; bit += 1) {
      a[t] = bit;
      yield* visit(t + 1, t, ones + bit);
    }
  }
  yield* visit(1, 1, 0);
}

function canonicalRotation(word) {
  let canonical = word;
  for (let i = 1; i < word.length; i += 1) {
    const rotated = word.slice(i) + word.slice(0, i);
    if (rotated < canonical) canonical = rotated;
  }
  return canonical;
}

function bruteBalancedNecklaces(states) {
  const found = new Set();
  for (let bits = 0; bits < 2 ** states; bits += 1) {
    const word = bits.toString(2).padStart(states, '0');
    let ones = 0;
    for (const bit of word) if (bit === '1') ones += 1;
    if (ones === states / 2) found.add(canonicalRotation(word));
  }
  return [...found].sort();
}

export function auditSmallGenerator(maxStates = 14) {
  const records = [];
  for (let states = 4; states <= maxStates; states += 2) {
    const streamed = [...balancedNecklaces(states)].sort();
    const brute = bruteBalancedNecklaces(states);
    let firstDifference = null;
    if (streamed.length !== brute.length) firstDifference = { streamedCount: streamed.length, bruteCount: brute.length };
    else for (let i = 0; i < streamed.length; i += 1) {
      if (streamed[i] !== brute[i]) {
        firstDifference = { index: i, streamed: streamed[i], brute: brute[i] };
        break;
      }
    }
    records.push({ states, count: streamed.length, matchesBruteForce: firstDifference === null, ...(firstDifference ? { firstDifference } : {}) });
  }
  return { method: 'streaming FKM with balance pruning compared against all binary words and canonical rotations', records };
}

function binomial(n, k) {
  let value = 1n;
  const smaller = Math.min(k, n - k);
  for (let i = 1; i <= smaller; i += 1) value = value * BigInt(n - smaller + i) / BigInt(i);
  return value;
}

function eulerPhi(number) {
  let remainder = number;
  let result = number;
  for (let prime = 2; prime * prime <= remainder; prime += 1) {
    if (remainder % prime !== 0) continue;
    while (remainder % prime === 0) remainder /= prime;
    result -= result / prime;
  }
  if (remainder > 1) result -= result / remainder;
  return result;
}

export function independentCountAudit(scans, priorStructuralByStates = []) {
  const observed = new Map([...priorStructuralByStates, ...scans].map(row => [row.states, row]));
  const records = [];
  for (let states = 4; states <= 30; states += 2) {
    const half = states / 2;
    let necklaceNumerator = 0n;
    for (let divisor = 1; divisor <= half; divisor += 1) {
      if (half % divisor === 0) necklaceNumerator += BigInt(eulerPhi(divisor)) * binomial(states / divisor, half / divisor);
    }
    if (necklaceNumerator % BigInt(states) !== 0n) throw new Error(`Burnside necklace count did not divide at n=${states}`);
    const expectedNecklaces = necklaceNumerator / BigInt(states);
    const expectedAchiral = half % 2 === 0 ? binomial(half, half / 2) : binomial(half - 1, (half - 1) / 2);
    const row = observed.get(states);
    const generatedNecklaces = row?.totalCount ?? row?.necklaceCount;
    const matches = row && BigInt(generatedNecklaces) === expectedNecklaces && BigInt(row.achiralCount) === expectedAchiral;
    records.push({
      states,
      generatedNecklaces: generatedNecklaces ?? null,
      expectedNecklaces: expectedNecklaces.toString(),
      generatedAchiral: row?.achiralCount ?? null,
      expectedAchiral: expectedAchiral.toString(),
      matches,
    });
  }
  return {
    formula: 'N(2m,m)=(1/(2m))*sum_{d|m} phi(d)*C(2m/d,m/d); achiral A_2m=C(m,m/2) for even m and C(m-1,(m-1)/2) for odd m',
    totalUniqueNecklacesThrough30: records.reduce((sum, row) => sum + BigInt(row.generatedNecklaces ?? 0), 0n).toString(),
    allMatch: records.every(row => row.matches),
    records,
  };
}

export function scanStateCount(states, { maxExtremalLabels = 12 } = {}) {
  const started = performance.now();
  const histogram = {};
  let totalCount = 0;
  let achiralCount = 0;
  let maxFiniteOnset = 0;
  let extremal = [];
  for (const labels of balancedNecklaces(states)) {
    totalCount += 1;
    const result = structuralOnset(labels, states);
    if (result.firstPositiveLength === null) {
      achiralCount += 1;
      histogram['none-through-state-count'] = (histogram['none-through-state-count'] ?? 0) + 1;
      continue;
    }
    const onset = result.firstPositiveLength;
    histogram[String(onset)] = (histogram[String(onset)] ?? 0) + 1;
    if (onset > maxFiniteOnset) {
      maxFiniteOnset = onset;
      extremal = [];
    }
    if (onset === maxFiniteOnset && extremal.length < maxExtremalLabels) {
      extremal.push({ labels, onset, witness: result.witness });
    }
  }
  return {
    states,
    totalCount,
    achiralCount,
    histogram,
    maxFiniteOnset,
    extremalWitnesses: extremal,
    elapsedSeconds: (performance.now() - started) / 1000,
  };
}

function verifySelected24() {
  const labels = '000110001101100011011011';
  const onset = structuralOnset(labels, labels.length);
  if (onset.firstPositiveLength !== 14) throw new Error(`expected n=24 selected necklace onset 14; got ${onset.firstPositiveLength}`);
  const forward = exactWordProbability(labels, onset.witness.word);
  const reverse = exactWordProbability(labels, onset.witness.reverse);
  const exactDifference = BigInt(forward.numerator) - BigInt(reverse.numerator);
  const factorDifference = BigInt(onset.witness.count - onset.witness.reverseCount);
  const power = BigInt(onset.firstPositiveLength - 1);
  const formulaDifference = (13n ** power - 5n ** power) * factorDifference;
  return {
    labels,
    onset,
    exactForward: forward,
    exactReverse: reverse,
    exactDifferenceNumerator: exactDifference.toString(),
    matchesMonotonePathFormula: exactDifference === formulaDifference,
    interpretation: 'The cyclic factor-count theorem certifies zero reversal divergence at every shorter length; this exact single-word calculation confirms the first asymmetric witness without enumerating all words.',
  };
}

function verifyStretchedWitness(k) {
  const labels = [...'001011'].flatMap(bit => Array(k).fill(Number(bit)));
  const word = `${'0'.repeat(k + 1)}${'1'.repeat(k)}0`;
  const reverse = [...word].reverse().join('');
  const forwardProbability = exactWordProbability(labels, word);
  const reverseProbability = exactWordProbability(labels, reverse);
  const observedDifference = BigInt(forwardProbability.numerator) - BigInt(reverseProbability.numerator);
  const predictedDifference = 13n ** BigInt(2 * k + 1) - 5n ** BigInt(2 * k + 1);
  return {
    copiesPerSymbol: k,
    states: labels.length,
    predictedFirstPositiveLength: 2 * k + 2,
    witness: { word, reverse },
    forwardProbability,
    reverseProbability,
    predictedDifferenceNumerator: predictedDifference.toString(),
    observedDifferenceNumerator: observedDifference.toString(),
    matchesExactMonotoneFormula: observedDifference === predictedDifference,
    enumeratedAllLength2kPlus2Words: false,
  };
}

function noiseLimitCheck() {
  const labels = [...'001011'].map(Number);
  const delta0 = (0.65 ** 3 - 0.25 ** 3) / 6;
  const limit = 64 * delta0 ** 2;
  const noiseValues = [0.4, 0.45, 0.475, 0.49, 0.495, 0.5];
  const records = noiseValues.map(noise => {
    const distribution = wordDistribution(createRing({ labels, noise }), 4);
    const d4 = divergence(distribution);
    const attenuation = 1 - 2 * noise;
    return {
      noise,
      d4Nats: d4,
      ...(attenuation > 0 ? { scaledD4: d4 / attenuation ** 6 } : {}),
      predictedLimit: limit,
    };
  });
  return { deltaAtNoiseZero: delta0, predictedLimitAsNoiseApproachesHalf: limit, records };
}

export async function scanGeometry({ stateCounts = [26, 28, 30], onProgress } = {}) {
  const memory = JSON.parse(await readFile(resolve('results/memory.json'), 'utf8'));
  const generatorAudit = auditSmallGenerator(14);
  if (generatorAudit.records.some(row => !row.matchesBruteForce)) throw new Error('streaming generator audit failed');
  const scans = [];
  for (const states of stateCounts) {
    const row = scanStateCount(states);
    scans.push(row);
    onProgress?.({ states, totalCount: row.totalCount, elapsedSeconds: row.elapsedSeconds });
  }
  const countAudit = independentCountAudit(scans, memory.structuralByStates);
  if (!countAudit.allMatch) throw new Error('independent necklace count formula audit failed');
  const memoryWitness = verifySelected24();
  return {
    method: 'streaming balanced FKM generation plus exact cyclic factor/reversal counts; this is a structural onset scan, not exhaustive temporal-word enumeration',
    scope: {
      stateCounts,
      totalNecklacesScannedAtNewStateCounts: scans.reduce((sum, row) => sum + row.totalCount, 0),
      totalNecklaces: countAudit.totalUniqueNecklacesThrough30,
      priorExactArithmeticChecks: memory.exactComparison,
    },
    generatorAudit,
    independentBurnsideAudit: countAudit,
    scans,
    selectedExactProbabilityCheck: memoryWitness,
    stretchedLongWitnesses: [verifyStretchedWitness(10), verifyStretchedWitness(100)],
    nearHalfNoiseLimitCheck: noiseLimitCheck(),
  };
}

export async function writeGeometry(options = {}) {
  const data = await scanGeometry(options);
  await mkdir(resolve('results'), { recursive: true });
  await writeFile(resolve('results/geometry-scan.json'), `${JSON.stringify(data, null, 2)}\n`);
  JSON.parse(await readFile(resolve('results/geometry-scan.json'), 'utf8'));
  return {
    path: 'results/geometry-scan.json',
    totalNecklaces: data.scope.totalNecklaces,
    scans: data.scans.map(row => ({ states: row.states, totalCount: row.totalCount, achiralCount: row.achiralCount, maxFiniteOnset: row.maxFiniteOnset, elapsedSeconds: row.elapsedSeconds })),
  };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const result = await writeGeometry({ onProgress: row => runtimeProcess.stderr.write(`completed n=${row.states}: ${row.totalCount} necklaces in ${row.elapsedSeconds.toFixed(2)}s\n`) });
    runtimeProcess.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
