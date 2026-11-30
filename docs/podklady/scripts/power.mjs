import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { analyzeMotif, approximatePowerByNoise, iidNoiseCovarianceCheck } from '../lab/witness-variance.mjs';

export async function writePowerResults({ maxLag = 400 } = {}) {
  const baseline = analyzeMotif({ noise: 0, maxLag });
  const data = {
    method: '48-state augmented hidden-state/last-three-observations Markov chain; numeric covariance truncation',
    units: { reward: 'signed motif count per four-bit window', variance: 'reward^2 per window', sampleSize: 'number of overlapping four-bit windows' },
    motif: { plus: '0010', minus: '0100', stationaryMeanAtNoiseZero: baseline.meanPerWindow },
    baseline: {
      ...baseline,
      covariancePrefix: baseline.covariances.slice(0, 16),
    },
    iidNoiseHalfCheck: iidNoiseCovarianceCheck(8),
    powerApproximation: {
      noiseSweep: approximatePowerByNoise([0, 0.1, 0.2, 0.3, 0.4, 0.45, 0.49], maxLag),
      rule: 'approximate windows by ((1.96*sigma_null + 0.84*sigma_alt)/abs(mu_alt))^2; sigma values use numerically truncated long-run variances',
      iidLimitComparison: 'also report the same-numerator approximation using the exact IID-noise-half variance 1/32 as an independent-window baseline',
      caveat: 'These are normal-approximation planning values, not Monte Carlo power estimates or exact finite-sample guarantees.',
    },
    finiteSampleVarianceChecks: baseline.finiteWindowChecks,
  };
  await mkdir(resolve('results'), { recursive: true });
  await writeFile(resolve('results/power.json'), `${JSON.stringify(data, null, 2)}\n`);
  return {
    path: 'results/power.json',
    mean: baseline.meanPerWindow,
    longRunVarianceAt200: baseline.longRunVarianceAt200,
    longRunVarianceAtMaxLag: baseline.longRunVarianceAtMaxLag,
    iidNoiseCheckError: data.iidNoiseHalfCheck.maxAbsoluteCovarianceError,
    maxFiniteWindowVarianceError: Math.max(...baseline.finiteWindowChecks.map(row => row.absoluteDifference)),
  };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const result = await writePowerResults();
    runtimeProcess.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
