import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRing, simulate, divergence, wordDistribution } from '../lab/core.mjs';
import { countWords, signedWitness } from '../lab/statistics.mjs';

const LENGTHS = [256, 1024, 4096, 16384];
const NOISES = [0, 0.1, 0.2, 0.3, 0.4];

function mean(values) {
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

function summarize(records) {
  const rawFinite = records.map(x => x.rawPlugInD).filter(Number.isFinite);
  return {
    records: records.length,
    meanSignedWitness: mean(records.map(x => x.signedMean)),
    meanAbsoluteSignedWitness: mean(records.map(x => Math.abs(x.signedMean))),
    meanRawPlugInDFiniteOnly: rawFinite.length ? mean(rawFinite) : null,
    rawPlugInInfiniteCount: records.length - rawFinite.length,
    meanSmoothedDHalf: mean(records.map(x => x.smoothedD)),
    meanMissingReversePairs: mean(records.map(x => x.missingReversePairs)),
    medianSmoothedDHalf: [...records.map(x => x.smoothedD)].sort((a,b) => a-b)[Math.floor(records.length / 2)],
  };
}

function analyzeRecord(record) {
  const estimate = countWords(record, 4, { pseudocount: 0.5 });
  const raw = countWords(record, 4, { pseudocount: 0 });
  return {
    signedMean: signedWitness(record).signedMean,
    rawPlugInD: raw.rawPlugInD,
    smoothedD: estimate.smoothedD,
    missingReversePairs: raw.missingReversePairs,
  };
}

function quantileThreshold(values, alpha) {
  const sorted = [...values].map(Math.abs).sort((a,b) => a-b);
  const rankOneBased = Math.ceil((1 - alpha) * (sorted.length + 1));
  const index = Math.max(0, Math.min(sorted.length - 1, rankOneBased - 1));
  return { threshold: sorted[index], rankOneBased: index + 1 };
}

function rateAbove(values, threshold) {
  return values.filter(x => Math.abs(x) > threshold).length / values.length;
}

/** Exact enumeration of the long-run variance for the fair-iid witness. */
export function iidWitnessVarianceAudit() {
  const f = word => word === '0010' ? 1 : word === '0100' ? -1 : 0;
  const meanF = 0;
  const covariance = [];
  for (let lag = 0; lag <= 4; lag += 1) {
    const horizon = lag + 4;
    let total = 0;
    const count = 2 ** horizon;
    for (let code = 0; code < count; code += 1) {
      const word = code.toString(2).padStart(horizon, '0');
      total += f(word.slice(0, 4)) * f(word.slice(lag, lag + 4));
    }
    covariance.push(total / count - meanF * meanF);
  }
  const longRunVariance = covariance[0] + 2 * covariance.slice(1, 4).reduce((a,b) => a+b, 0);
  assert.deepEqual(covariance, [1/8, -1/32, -1/64, 0, 0]);
  assert.equal(longRunVariance, 1/32);
  const finiteRecordVariance = [];
  for (const blockCount of [2, 3, 4, 8]) {
    const horizon = blockCount + 3;
    let sum = 0;
    let sumSquares = 0;
    const outcomes = 2 ** horizon;
    for (let code = 0; code < outcomes; code += 1) {
      const word = code.toString(2).padStart(horizon, '0');
      let witnessSum = 0;
      for (let start = 0; start < blockCount; start += 1) witnessSum += f(word.slice(start, start + 4));
      sum += witnessSum;
      sumSquares += witnessSum * witnessSum;
    }
    const observed = (sumSquares / outcomes - (sum / outcomes) ** 2) / (blockCount ** 2);
    const predicted = 1 / (32 * blockCount) + 1 / (8 * blockCount ** 2);
    assert.ok(Math.abs(observed - predicted) < 1e-15);
    finiteRecordVariance.push({ blockCount, exactVarianceOfMean: observed, formula: predicted });
  }
  return {
    method: 'exhaustively enumerated fair iid binary windows of length 4+h, h=0..4',
    covarianceByLag: covariance,
    longRunVarianceOfSum: longRunVariance,
    asymptoticVarianceOfSampleMeanTimesN: longRunVariance,
    finiteRecordVariance,
    finiteVarianceFormula: '1/(32*M) + 1/(8*M^2) for M >= 2 overlapping blocks',
    asymptoticStandardError: 'sqrt(1/(32*M)); overlapping windows are dependent',
  };
}

/**
 * Seed-split calibration for one record length. Each null gets its own
 * model-specific train and held-out seed ranges; alternatives are evaluated
 * against both thresholds only as model-specific comparisons.
 */
export function calibrateLength(recordLength, { repetitions = 200, alpha = 0.05 } = {}) {
  assert.ok(LENGTHS.includes(recordLength), 'unsupported record length');
  const nIndex = LENGTHS.indexOf(recordLength);
  const nullSpecs = [
    { key: 'achiralBiased', labels: [0,0,0,1,1,1], p: 0.65, q: 0.25, stay: 0.1, noise: 0 },
    { key: 'equilibriumChiralLabels', labels: [0,0,1,0,1,1], p: 0.45, q: 0.45, stay: 0.1, noise: 0 },
  ];
  const nullsByNoise = {};
  for (let noiseIndex = 0; noiseIndex < NOISES.length; noiseIndex += 1) {
    const noise = NOISES[noiseIndex];
    const nulls = {};
    for (let j = 0; j < nullSpecs.length; j += 1) {
      const spec = { ...nullSpecs[j], noise };
      const model = createRing(spec);
      const trainStart = 100000 + noiseIndex * 10000000 + j * 1000000 + nIndex * 10000;
      const evalStart = 200000 + noiseIndex * 10000000 + j * 1000000 + nIndex * 10000;
      const train = [];
      const heldOut = [];
      for (let i = 0; i < repetitions; i += 1) {
        train.push(analyzeRecord(simulate(model, { length: recordLength, seed: trainStart + i }).word));
        heldOut.push(analyzeRecord(simulate(model, { length: recordLength, seed: evalStart + i }).word));
      }
      const calibration = quantileThreshold(train.map(x => x.signedMean), alpha);
      nulls[spec.key] = {
        model: { labels: spec.labels.join(''), p: spec.p, q: spec.q, stay: spec.stay, noise: spec.noise },
        trueD4: divergence(wordDistribution(model, 4)),
        seedRanges: { calibration: [trainStart, trainStart + repetitions - 1], heldOut: [evalStart, evalStart + repetitions - 1] },
        alpha,
        threshold: calibration.threshold,
        thresholdRankOneBased: calibration.rankOneBased,
        calibrationSummary: summarize(train),
        heldOutSummary: summarize(heldOut),
        heldOutFalsePositiveRate: rateAbove(heldOut.map(x => x.signedMean), calibration.threshold),
      };
    }
    nullsByNoise[String(noise)] = nulls;
  }

  const alternative = [];
  for (let j = 0; j < NOISES.length; j += 1) {
    const noise = NOISES[j];
    const spec = { labels: [0,0,1,0,1,1], p: 0.65, q: 0.25, stay: 0.1, noise };
    const model = createRing(spec);
    const seedStart = 50000000 + j * 1000000 + nIndex * 10000;
    const records = [];
    for (let i = 0; i < repetitions; i += 1) {
      records.push(analyzeRecord(simulate(model, { length: recordLength, seed: seedStart + i }).word));
    }
    const witnessValues = records.map(x => x.signedMean);
    const powers = Object.fromEntries(Object.entries(nullsByNoise[String(noise)]).map(([key, nullResult]) => [
      key, rateAbove(witnessValues, nullResult.threshold),
    ]));
    alternative.push({
      model: { labels: spec.labels.join(''), p: spec.p, q: spec.q, stay: spec.stay, noise },
      theoreticalD4: divergence(wordDistribution(model, 4)),
      seedRange: [seedStart, seedStart + repetitions - 1],
      summary: summarize(records),
      powerByNullCalibration: powers,
    });
  }

  return {
    recordLength,
    repetitionsPerSplit: repetitions,
    blockLength: 4,
    nullsByNoise,
    alternative,
  };
}

export function buildCalibrationReport(calibration) {
  return {
    status: 'completed',
    description: 'Finite-record calibration of overlapping four-symbol KL and the signed 0010-vs-0100 witness.',
    method: {
      wordLength: 4,
      overlappingBlockCount: 'M=N-3',
      rawPlugInKL: 'sum_w p_hat(w) log[p_hat(w)/p_hat(reverse(w))]; Infinity if positive mass has zero reverse mass',
      smoothedKL: 'symmetric pseudocount 0.5 on each of 16 words; denominator M+8',
      missingReversePairs: 'unordered nonpalindromic pairs with exactly one count zero',
      witness: '(count(0010)-count(0100))/M',
      threshold: 'two-sided absolute witness; empirical rank k=clamp(ceil((1-alpha)*(R+1)),1,R), reject strictly above threshold',
      seedSplit: 'calibration and held-out ranges are disjoint and recorded per null; alternative ranges are recorded',
      interpretation: 'FPR and power apply only to the specified models, noise, N, statistic, and seed protocol.',
      rng: 'createRing/simulate seeded deterministic PRNG',
    },
    models: {
      nulls: [
        'labels=000111, p=.65, q=.25, stay=.10; biased hidden walk, reversible observation',
        'labels=001011, p=q=.45, stay=.10; equilibrium hidden walk, reversible observation',
      ],
      alternative: 'labels=001011, p=.65, q=.25, stay=.10; independent flip noise in {0,.1,.2,.3,.4}',
    },
    iidWitnessVariance: iidWitnessVarianceAudit(),
    lengths: calibration.map(row => row.recordLength),
    repetitionsPerSplit: Object.fromEntries(calibration.map(row => [row.recordLength, row.repetitionsPerSplit])),
    calibration,
  };
}

export function runCalibration({ repetitions = 200, longRecordRepetitions = 60, lengths = LENGTHS } = {}) {
  const calibration = lengths.map(length => calibrateLength(length, {
    repetitions: length >= 16384 ? longRecordRepetitions : repetitions,
  }));
  return buildCalibrationReport(calibration);
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const report = runCalibration();
  const outPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../results/calibration.json');
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ status: report.status, lengths: report.calibration.map(x => x.recordLength), output: outPath }) + '\n');
}
