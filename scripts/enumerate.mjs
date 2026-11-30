import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { blockProfile, createRing, divergence, hiddenEntropyRate, wordDistribution } from '../lab/core.mjs';

const DEFAULT_MAX_LENGTH = 6;
const DEFAULT_MAX_STATES = 14;
const DEFAULT_NOISE = 0;

function parseArgs(argv) {
  const options = { maxLength: DEFAULT_MAX_LENGTH, maxStates: DEFAULT_MAX_STATES, noise: DEFAULT_NOISE };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--max-length') options.maxLength = Number(argv[++i]);
    else if (arg === '--max-states') options.maxStates = Number(argv[++i]);
    else if (arg === '--noise') options.noise = Number(argv[++i]);
    else throw new Error(`unknown option: ${arg}`);
  }
  if (!Number.isInteger(options.maxLength) || options.maxLength < 1 || options.maxLength > 16) {
    throw new RangeError('--max-length must be an integer from 1 to 16');
  }
  if (!Number.isInteger(options.maxStates) || options.maxStates < 4 || options.maxStates > 14 || options.maxStates % 2) {
    throw new RangeError('--max-states must be an even integer from 4 to 14');
  }
  if (!Number.isFinite(options.noise) || options.noise < 0 || options.noise > 1) {
    throw new RangeError('--noise must be in [0, 1]');
  }
  return options;
}

function rotations(word) {
  return Array.from({ length: word.length }, (_, i) => word.slice(i) + word.slice(0, i));
}

function canonicalRotation(word) {
  return rotations(word).sort()[0];
}

function necklaces(states) {
  const weight = states / 2;
  const unique = new Set();
  for (let bits = 0; bits < 2 ** states; bits += 1) {
    const word = bits.toString(2).padStart(states, '0');
    if ([...word].filter(bit => bit === '1').length !== weight) continue;
    unique.add(canonicalRotation(word));
  }
  return [...unique].sort();
}

function reverseNecklace(word) {
  return canonicalRotation([...word].reverse().join(''));
}

function finite(x) {
  return Number.isFinite(x) ? x : String(x);
}

function summary(word, maxLength, noise) {
  const model = createRing({ labels: [...word].map(Number), noise });
  const profile = blockProfile(model, maxLength);
  const positive = profile.find(row => row.length > 1 && row.raw > 1e-12);
  return {
    labels: word,
    states: word.length,
    achiral: word === reverseNecklace(word),
    firstPositiveLength: positive?.length ?? null,
    profile: profile.map(row => ({
      length: row.length,
      rawNats: finite(row.raw),
      ...(row.perTransition === undefined ? {} : { perTransitionNats: finite(row.perTransition) }),
    })),
  };
}

export function enumerateResults({ maxLength = DEFAULT_MAX_LENGTH, maxStates = DEFAULT_MAX_STATES, noise = DEFAULT_NOISE } = {}) {
  const referenceWord = '001011';
  const referenceModel = createRing({ labels: [...referenceWord].map(Number), noise });
  const controls = ['000111', '010101', '001101', '101100'].map(labels => ({
    name: labels === '001101' ? 'reverse-of-001011' : labels === '101100' ? 'rotation-of-001011' : labels,
    ...summary(labels, maxLength, noise),
  }));
  const baseline = {
    method: 'exhaustive binary-word enumeration with floating-point forward algorithm',
    parameters: { p: 0.65, q: 0.25, stay: 0.1, noise, stationary: 'uniform' },
    reference: summary(referenceWord, maxLength, noise),
    hiddenEntropyRateNatsPerStep: finite(hiddenEntropyRate(referenceModel)),
    controls,
  };

  const records = [];
  for (let states = 4; states <= maxStates; states += 2) {
    for (const labels of necklaces(states)) records.push(summary(labels, maxLength, noise));
  }
  const rankings = [];
  for (let length = 2; length <= maxLength; length += 1) {
    const rows = records.map(row => ({
      labels: row.labels,
      states: row.states,
      achiral: row.achiral,
      rawNats: row.profile[length - 1].rawNats,
      perTransitionNats: row.profile[length - 1].perTransitionNats,
    }));
    rows.sort((a, b) => Number(b.rawNats) - Number(a.rawNats) || a.labels.localeCompare(b.labels));
    rankings.push({ length, rows });
  }
  return {
    baseline,
    metadata: {
      method: baseline.method,
      parameters: baseline.parameters,
      rule: 'balanced binary necklaces; one lexicographically canonical representative per rotation class',
      achirality: 'a necklace is achiral when reversal is a rotation of itself',
      maxLength,
      maxStates,
      noise,
      necklaceCount: records.length,
    },
    necklaces: records,
    rankings,
  };
}

export function computeNoiseSweep({ labels = [...'001011'].map(Number), steps = 20 } = {}) {
  if (!Number.isInteger(steps) || steps < 1 || steps > 100) throw new RangeError('steps must be in [1, 100]');
  const records = [];
  let baselineDelta = null;
  for (let i = 0; i <= steps; i += 1) {
    const noise = 0.5 * i / steps;
    const model = createRing({ labels, noise });
    const distribution = wordDistribution(model, 4);
    const byWord = new Map(distribution.map(row => [row.word, row.probability]));
    const delta = byWord.get('0010') - byWord.get('0100');
    const d4 = divergence(distribution);
    if (baselineDelta === null) baselineDelta = delta;
    const attenuation = 1 - 2 * noise;
    records.push({
      noise,
      p0010: byWord.get('0010'),
      p0100: byWord.get('0100'),
      delta0010Minus0100: delta,
      predictedDeltaByCubicLaw: baselineDelta * attenuation ** 3,
      d4Nats: finite(d4),
      ...(attenuation > 0 ? { d4DividedByAttenuationSixth: d4 / attenuation ** 6 } : {}),
    });
  }
  return {
    method: 'exhaustive length-four binary-word probabilities from the forward algorithm',
    labels: labels.join(''),
    transition: { p: 0.65, q: 0.25, stay: 0.1 },
    hypothesis: 'The signed reversal-sensitive probability difference P(0010)-P(0100) attenuates by (1-2*noise)^3.',
    records,
  };
}

export async function writeResults(options = {}) {
  const outputDir = resolve('results');
  await mkdir(outputDir, { recursive: true });
  const baseline = enumerateResults({ ...options, maxStates: 6 });
  const all = enumerateResults(options);
  await writeFile(resolve(outputDir, 'core-baseline.json'), `${JSON.stringify(baseline.baseline, null, 2)}\n`);
  await writeFile(resolve(outputDir, 'necklaces.json'), `${JSON.stringify(all, null, 2)}\n`);
  const noiseSweep = computeNoiseSweep();
  await writeFile(resolve(outputDir, 'noise-sweep.json'), `${JSON.stringify(noiseSweep, null, 2)}\n`);
  return { baselinePath: 'results/core-baseline.json', necklacesPath: 'results/necklaces.json', noiseSweepPath: 'results/noise-sweep.json', necklaceCount: all.metadata.necklaceCount };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const outcome = await writeResults(parseArgs(runtimeProcess.argv.slice(2)));
    runtimeProcess.stdout.write(`${JSON.stringify(outcome)}\n`);
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
