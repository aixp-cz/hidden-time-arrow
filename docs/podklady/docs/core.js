/**
 * Exhaustive forward-algorithm calculations for a binary-emission hidden
 * Markov model on a biased ring. Probabilities are floating point, while the
 * word enumeration itself is exhaustive (there is no Monte Carlo estimate).
 */

function probability(value, name) {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`${name} must be a finite probability in [0, 1]`);
  }
}

/** Create an n-state ring with clockwise, counter-clockwise, and stay moves. */
function createRing({ labels, p = 0.65, q = 0.25, stay = 0.1, noise = 0 }) {
  if (!Array.isArray(labels) || labels.length < 3 || labels.some(x => x !== 0 && x !== 1 && x !== '0' && x !== '1')) {
    throw new TypeError('labels must be an array of at least three binary symbols');
  }
  probability(p, 'p');
  probability(q, 'q');
  probability(stay, 'stay');
  probability(noise, 'noise');
  if (Math.abs(p + q + stay - 1) > 1e-12) {
    throw new RangeError('p + q + stay must equal 1');
  }
  const normalizedLabels = labels.map(Number);
  const n = labels.length;
  const transition = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    transition[i][(i + 1) % n] += p;
    transition[i][(i + n - 1) % n] += q;
    transition[i][i] += stay;
  }
  return Object.freeze({
    labels: Object.freeze(normalizedLabels),
    p,
    q,
    stay,
    noise,
    transition: Object.freeze(transition.map(row => Object.freeze(row))),
    stationary: Object.freeze(Array(n).fill(1 / n)),
  });
}

function emission(model, state, bit) {
  return model.labels[state] === bit ? 1 - model.noise : model.noise;
}

/** Enumerate P(w) for every binary word of the requested length. */
function wordDistribution(model, length) {
  if (!model || !Array.isArray(model.labels) || !Array.isArray(model.transition)) {
    throw new TypeError('model must be returned by createRing');
  }
  if (!Number.isInteger(length) || length < 1 || length > 16) {
    throw new RangeError('length must be an integer in [1, 16] (enumeration is exponential in length)');
  }
  const n = model.labels.length;
  const out = new Array(2 ** length);
  for (let code = 0; code < out.length; code += 1) {
    const word = code.toString(2).padStart(length, '0');
    let alpha = model.stationary.map((mass, state) => mass * emission(model, state, Number(word[0])));
    for (let t = 1; t < length; t += 1) {
      const next = Array(n).fill(0);
      for (let i = 0; i < n; i += 1) {
        if (alpha[i] === 0) continue;
        for (let j = 0; j < n; j += 1) {
          next[j] += alpha[i] * model.transition[i][j];
        }
      }
      const bit = Number(word[t]);
      for (let j = 0; j < n; j += 1) next[j] *= emission(model, j, bit);
      alpha = next;
    }
    out[code] = { word, probability: alpha.reduce((a, b) => a + b, 0) };
  }
  return out;
}

/** D(P(W)||P(reverse(W))) in nats, with the standard zero-mass convention. */
function divergence(distribution) {
  const byWord = new Map(distribution.map(({ word, probability: mass }) => [word, mass]));
  let value = 0;
  const seen = new Set();
  for (const [word, mass] of byWord) {
    if (mass < 0 || !Number.isFinite(mass)) throw new RangeError(`invalid probability for ${word}`);
    if (seen.has(word)) continue;
    const reverseWord = [...word].reverse().join('');
    const reverseMass = byWord.get(reverseWord) ?? 0;
    seen.add(word);
    seen.add(reverseWord);
    if (reverseWord === word) continue;
    if (mass === 0 && reverseMass === 0) continue;
    if (mass === 0 || reverseMass === 0) return Infinity;
    if (Math.abs(mass - reverseMass) <= 8 * Number.EPSILON * Math.max(mass, reverseMass)) continue;
    // Summing a reversal pair as (a-b)log(a/b) is algebraically identical
    // to the two KL terms and is nonnegative without cancellation noise.
    value += (mass - reverseMass) * (Math.log(mass) - Math.log(reverseMass));
  }
  return value;
}

/** Raw block divergences and per-transition values for lengths > 1. */
function blockProfile(model, maxLength) {
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 16) {
    throw new RangeError('maxLength must be an integer in [1, 16] (enumeration is exponential in length)');
  }
  const profile = [];
  for (let length = 1; length <= maxLength; length += 1) {
    const raw = divergence(wordDistribution(model, length));
    profile.push({
      length,
      raw,
      ...(length > 1 ? { perTransition: raw / (length - 1) } : {}),
    });
  }
  return profile;
}

/** Full-chain path irreversibility rate in nats per hidden transition. */
function hiddenEntropyRate(model) {
  if (model.p === model.q) return 0;
  if (model.p === 0 || model.q === 0) return Infinity;
  return (model.p - model.q) * (Math.log(model.p) - Math.log(model.q));
}

function seedNumber(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const text = String(seed ?? 0);
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Simulate one hidden path and emitted bit word using a deterministic PRNG. */
function simulate(model, { length, seed = 0 } = {}) {
  if (!Number.isInteger(length) || length < 1) throw new RangeError('length must be a positive integer');
  let state = seedNumber(seed);
  const random = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const choose = weights => {
    const r = random();
    let cumulative = 0;
    for (let i = 0; i < weights.length; i += 1) {
      cumulative += weights[i];
      if (r < cumulative) return i;
    }
    return weights.length - 1;
  };
  const hiddenStates = [choose(model.stationary)];
  const emitted = [];
  for (let t = 0; t < length; t += 1) {
    const current = hiddenStates[t];
    const flip = random() < model.noise;
    emitted.push(String(model.labels[current] ^ Number(flip)));
    if (t + 1 < length) hiddenStates.push(choose(model.transition[current]));
  }
  return { hiddenStates, word: emitted.join('') };
}

;globalThis.TimeArrow = Object.freeze({ createRing, wordDistribution, divergence, blockProfile, hiddenEntropyRate, simulate });
