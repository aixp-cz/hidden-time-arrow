import { createRing, wordDistribution } from './core.mjs';

const REFERENCE = '001011';
const WORD_A = '0010';
const WORD_B = '0100';

function transitionProbability(model, state, bit) {
  return model.labels[state] === bit ? 1 - model.noise : model.noise;
}

function jointStationaryHistory(model) {
  const n = model.labels.length;
  const historyCount = 8;
  const joint = Array(n * historyCount).fill(0);
  for (let history = 0; history < historyCount; history += 1) {
    const bits = history.toString(2).padStart(3, '0').split('').map(Number);
    let alpha = model.stationary.map((mass, state) => mass * transitionProbability(model, state, bits[0]));
    for (let t = 1; t < 3; t += 1) {
      const next = Array(n).fill(0);
      for (let i = 0; i < n; i += 1) {
        if (alpha[i] === 0) continue;
        for (let j = 0; j < n; j += 1) {
          next[j] += alpha[i] * model.transition[i][j];
        }
      }
      for (let j = 0; j < n; j += 1) next[j] *= transitionProbability(model, j, bits[t]);
      alpha = next;
    }
    for (let state = 0; state < n; state += 1) joint[state * historyCount + history] = alpha[state];
  }
  return joint;
}

function rewardForHistory(history, bit) {
  const word = history.toString(2).padStart(3, '0') + bit;
  return word === WORD_A ? 1 : word === WORD_B ? -1 : 0;
}

function buildAugmented({ p, q, stay, noise, labels = [...REFERENCE].map(Number) }) {
  const model = createRing({ labels, p, q, stay, noise });
  const hiddenStates = model.labels.length;
  const histories = 8;
  const dimension = hiddenStates * histories;
  const transition = Array.from({ length: dimension }, () => Array(dimension).fill(0));
  const edgeReward = Array.from({ length: dimension }, () => Array(dimension).fill(0));
  for (let state = 0; state < hiddenStates; state += 1) {
    for (let history = 0; history < histories; history += 1) {
      const from = state * histories + history;
      for (let nextState = 0; nextState < hiddenStates; nextState += 1) {
        for (let bit = 0; bit <= 1; bit += 1) {
          const probability = model.transition[state][nextState] * transitionProbability(model, nextState, bit);
          if (probability === 0) continue;
          const nextHistory = ((history << 1) & 7) | bit;
          const to = nextState * histories + nextHistory;
          transition[from][to] += probability;
          edgeReward[from][to] = rewardForHistory(history, bit);
        }
      }
    }
  }
  const stationary = jointStationaryHistory(model);
  return { model, hiddenStates, histories, dimension, transition, edgeReward, stationary };
}

function dot(left, right) {
  let sum = 0;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * right[i];
  return sum;
}

function matrixVector(matrix, vector) {
  return matrix.map(row => dot(row, vector));
}

function computeMoments(system, maxLag) {
  const { dimension, transition: P, edgeReward: reward, stationary: pi } = system;
  const edgeExpectation = Array(dimension).fill(0);
  let mean = 0;
  for (let i = 0; i < dimension; i += 1) {
    for (let j = 0; j < dimension; j += 1) edgeExpectation[i] += P[i][j] * reward[i][j];
    mean += pi[i] * edgeExpectation[i];
  }
  const centeredReward = Array.from({ length: dimension }, (_, i) => Array.from({ length: dimension }, (_, j) => reward[i][j] - mean));
  const g = edgeExpectation.map(value => value - mean);
  let gamma0 = 0;
  for (let i = 0; i < dimension; i += 1) {
    for (let j = 0; j < dimension; j += 1) {
      gamma0 += pi[i] * P[i][j] * centeredReward[i][j] ** 2;
    }
  }
  const covariances = [gamma0];
  let v = g;
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let covariance = 0;
    for (let i = 0; i < dimension; i += 1) {
      for (let j = 0; j < dimension; j += 1) {
        covariance += pi[i] * P[i][j] * centeredReward[i][j] * v[j];
      }
    }
    covariances.push(covariance);
    v = matrixVector(P, v);
  }
  const longRunVarianceAt = lag => covariances[0] + 2 * covariances.slice(1, lag + 1).reduce((sum, value) => sum + value, 0);
  return {
    mean,
    gamma0,
    covariances,
    longRunVarianceAt,
    terminalPropagatedMean: Math.max(...v.map(Math.abs)),
  };
}

export function finiteWindowAverageVariance(covariances, windowCount) {
  if (!Number.isInteger(windowCount) || windowCount < 1) throw new RangeError('windowCount must be positive');
  if (covariances.length < windowCount) throw new RangeError('covariances must include lags 0 through windowCount-1');
  let total = windowCount * covariances[0];
  for (let lag = 1; lag < windowCount; lag += 1) total += 2 * (windowCount - lag) * covariances[lag];
  return total / windowCount ** 2;
}

function exactWordVariance(systemParameters, windowCount) {
  const model = createRing({ ...systemParameters, labels: [...REFERENCE].map(Number) });
  const wordLength = windowCount + 3;
  const distribution = wordDistribution(model, wordLength);
  let mean = 0;
  let secondMoment = 0;
  for (const { word, probability } of distribution) {
    let score = 0;
    for (let start = 0; start < windowCount; start += 1) {
      const block = word.slice(start, start + 4);
      score += block === WORD_A ? 1 : block === WORD_B ? -1 : 0;
    }
    mean += probability * score;
    secondMoment += probability * score ** 2;
  }
  return { mean: mean / windowCount, varianceOfAverage: (secondMoment - mean ** 2) / windowCount ** 2, wordLength };
}

export function analyzeMotif({ noise = 0, p = 0.65, q = 0.25, stay = 0.1, maxLag = 400 } = {}) {
  if (!Number.isInteger(maxLag) || maxLag < 1 || maxLag > 2000) throw new RangeError('maxLag must be in [1, 2000]');
  const system = buildAugmented({ p, q, stay, noise });
  const moments = computeMoments(system, maxLag);
  const direct = wordDistribution(system.model, 4);
  const byWord = new Map(direct.map(row => [row.word, row.probability]));
  const motifMeanFromBlocks = byWord.get(WORD_A) - byWord.get(WORD_B);
  return {
    parameters: { p, q, stay, noise },
    stateDimension: system.dimension,
    stationaryMassSum: system.stationary.reduce((sum, value) => sum + value, 0),
    meanPerWindow: moments.mean,
    motifMeanFromFourBlockProbabilities: motifMeanFromBlocks,
    meanAgreement: Math.abs(moments.mean - motifMeanFromBlocks),
    gamma0: moments.gamma0,
    covariances: moments.covariances,
    longRunVarianceAt200: maxLag >= 200 ? moments.longRunVarianceAt(200) : null,
    longRunVarianceAtMaxLag: moments.longRunVarianceAt(maxLag),
    truncationDiagnostic: {
      maxLag,
      maxLagCovariance: moments.covariances[maxLag],
      propagatedCenteredMeanInfinityNorm: moments.terminalPropagatedMean,
      lowerCutoffDifference: maxLag >= 200 ? Math.abs(moments.longRunVarianceAt(maxLag) - moments.longRunVarianceAt(200)) : null,
      exact: false,
    },
    finiteWindowChecks: [1, 2, 3, 5, 8, 10].map(windowCount => {
      const theoretical = finiteWindowAverageVariance(moments.covariances, windowCount);
      const exhaustive = exactWordVariance({ p, q, stay, noise }, windowCount);
      return {
        windowCount,
        wordLength: exhaustive.wordLength,
        covarianceFormulaVariance: theoretical,
        exhaustiveWordVariance: exhaustive.varianceOfAverage,
        absoluteDifference: Math.abs(theoretical - exhaustive.varianceOfAverage),
        covarianceFormulaMean: moments.mean,
        exhaustiveWordMean: exhaustive.mean,
      };
    }),
  };
}

export function iidNoiseCovarianceCheck(maxLag = 8) {
  const moments = computeMoments(buildAugmented({ p: 0.65, q: 0.25, stay: 0.1, noise: 0.5 }), maxLag);
  const expected = [1 / 8, -1 / 32, -1 / 64, ...Array(Math.max(0, maxLag - 2)).fill(0)];
  const maxError = Math.max(...expected.map((value, index) => Math.abs(value - moments.covariances[index])));
  return {
    expectedCovariances: expected,
    observedCovariances: moments.covariances.slice(0, expected.length),
    expectedLongRunVariance: 1 / 32,
    observedLongRunVariance: moments.longRunVarianceAt(maxLag),
    maxAbsoluteCovarianceError: maxError,
  };
}

export function approximatePowerByNoise(noiseValues = [0, 0.1, 0.2, 0.3, 0.4, 0.45, 0.49], maxLag = 400) {
  const rows = [];
  for (const noise of noiseValues) {
    const alternativeMoments = computeMoments(buildAugmented({ p: 0.65, q: 0.25, stay: 0.1, noise }), maxLag);
    const nullMoments = computeMoments(buildAugmented({ p: 0.45, q: 0.45, stay: 0.1, noise }), maxLag);
    const sigmaAlt = Math.sqrt(Math.max(0, alternativeMoments.longRunVarianceAt(maxLag)));
    const sigmaNull = Math.sqrt(Math.max(0, nullMoments.longRunVarianceAt(maxLag)));
    const mu = Math.abs(alternativeMoments.mean);
    const attenuation = 1 - 2 * noise;
    const estimatedWindows = mu === 0 ? Infinity : ((1.96 * sigmaNull + 0.84 * sigmaAlt) / mu) ** 2;
    const iidLimitVariance = 1 / 32;
    const iidLimitWindows = mu === 0 ? Infinity : (1.96 + 0.84) ** 2 * iidLimitVariance / mu ** 2;
    rows.push({
      noise,
      signalMean: alternativeMoments.mean,
      nullMean: nullMoments.mean,
      alternativeLongRunVariance: alternativeMoments.longRunVarianceAt(maxLag),
      nullLongRunVariance: nullMoments.longRunVarianceAt(maxLag),
      approximate80PercentPowerWindows: Number.isFinite(estimatedWindows) ? Math.ceil(estimatedWindows) : 'Infinity',
      approximateOutputBits: Number.isFinite(estimatedWindows) ? Math.ceil(estimatedWindows) + 3 : 'Infinity',
      iidLimitVariance: iidLimitVariance,
      iidLimitBaseline80PercentPowerWindows: Number.isFinite(iidLimitWindows) ? Math.ceil(iidLimitWindows) : 'Infinity',
      attenuation,
      ...(attenuation > 0 ? { powerWindowsTimesAttenuationSixth: estimatedWindows * attenuation ** 6 } : {}),
      approximation: 'normal approximation; two-sided 5% null threshold and 80% positive-direction power, using threshold 1.96*sigma_null + 0.84*sigma_alt',
    });
  }
  return rows;
}
