/** Exact integer path counts for the deterministic-emission biased ring.
 * Transition weights 13:5:2 represent probabilities .65:.25:.10 exactly.
 */

const DEFAULT_WEIGHTS = Object.freeze({ clockwise: 13n, counterclockwise: 5n, stay: 2n, denominator: 20n });

function normalizeLabels(labels) {
  const text = typeof labels === 'string' ? [...labels] : labels;
  if (!Array.isArray(text) || text.length < 3 || text.some(x => x !== 0 && x !== 1 && x !== '0' && x !== '1')) {
    throw new TypeError('labels must contain at least three binary symbols');
  }
  return text.map(Number);
}

function normalizeWeights(weights) {
  const result = {
    clockwise: BigInt(weights.clockwise),
    counterclockwise: BigInt(weights.counterclockwise),
    stay: BigInt(weights.stay),
    denominator: BigInt(weights.denominator),
  };
  if (Object.values(result).some(x => x < 0n) || result.denominator <= 0n) {
    throw new RangeError('transition weights must be nonnegative and denominator positive');
  }
  if (result.clockwise + result.counterclockwise + result.stay !== result.denominator) {
    throw new RangeError('integer transition weights must sum to denominator');
  }
  return result;
}

function reverse(word) {
  return [...word].reverse().join('');
}

function nextLayer(counts, labels, weights) {
  const n = labels.length;
  const next = new Map();
  for (const [word, alpha] of counts) {
    const propagated = Array(n).fill(0n);
    for (let i = 0; i < n; i += 1) {
      const mass = alpha[i];
      if (mass === 0n) continue;
      propagated[(i + 1) % n] += mass * weights.clockwise;
      propagated[(i + n - 1) % n] += mass * weights.counterclockwise;
      propagated[i] += mass * weights.stay;
    }
    for (let bit = 0; bit <= 1; bit += 1) {
      const filtered = propagated.map((mass, state) => labels[state] === bit ? mass : 0n);
      next.set(word + bit, filtered);
    }
  }
  return next;
}

function layerOne(labels) {
  const result = new Map();
  for (let bit = 0; bit <= 1; bit += 1) {
    result.set(String(bit), labels.map(label => label === bit ? 1n : 0n));
  }
  return result;
}

/** Exact numerators for every word: P(w) = numerator / (n * den^(L-1)). */
export function exactWordDistribution(labelsInput, length, weightInput = DEFAULT_WEIGHTS) {
  const labels = normalizeLabels(labelsInput);
  const weights = normalizeWeights(weightInput);
  if (!Number.isInteger(length) || length < 1 || length > 16) {
    throw new RangeError('length must be an integer in [1, 16]');
  }
  let counts = layerOne(labels);
  for (let currentLength = 2; currentLength <= length; currentLength += 1) {
    counts = nextLayer(counts, labels, weights);
  }
  const denominator = BigInt(labels.length) * weights.denominator ** BigInt(length - 1);
  return [...counts].map(([word, alpha]) => ({
    word,
    numerator: alpha.reduce((sum, mass) => sum + mass, 0n).toString(),
    denominator: denominator.toString(),
  }));
}

/** Exact probability for one observed word, without allocating all 2^L words. */
export function exactWordProbability(labelsInput, wordInput, weightInput = DEFAULT_WEIGHTS) {
  const labels = normalizeLabels(labelsInput);
  const word = typeof wordInput === 'string' ? wordInput : [...wordInput].join('');
  const weights = normalizeWeights(weightInput);
  if (!word || word.length > 1024 || [...word].some(bit => bit !== '0' && bit !== '1')) {
    throw new RangeError('word must be a nonempty binary string of length at most 1024');
  }
  let alpha = labels.map(label => label === Number(word[0]) ? 1n : 0n);
  for (let t = 1; t < word.length; t += 1) {
    const propagated = Array(labels.length).fill(0n);
    for (let i = 0; i < labels.length; i += 1) {
      const mass = alpha[i];
      if (mass === 0n) continue;
      propagated[(i + 1) % labels.length] += mass * weights.clockwise;
      propagated[(i + labels.length - 1) % labels.length] += mass * weights.counterclockwise;
      propagated[i] += mass * weights.stay;
    }
    const bit = Number(word[t]);
    alpha = propagated.map((mass, state) => labels[state] === bit ? mass : 0n);
  }
  const numerator = alpha.reduce((sum, mass) => sum + mass, 0n);
  const denominator = BigInt(labels.length) * weights.denominator ** BigInt(word.length - 1);
  return { word, numerator: numerator.toString(), denominator: denominator.toString() };
}

/** Find the shortest length whose exact distribution differs from its reversal. */
export function firstExactAsymmetry(labelsInput, maxLength = 10, weightInput = DEFAULT_WEIGHTS) {
  const labels = normalizeLabels(labelsInput);
  const weights = normalizeWeights(weightInput);
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 16) {
    throw new RangeError('maxLength must be an integer in [1, 16]');
  }
  let counts = layerOne(labels);
  for (let length = 1; length <= maxLength; length += 1) {
    if (length > 1) counts = nextLayer(counts, labels, weights);
    const wordCounts = new Map([...counts].map(([word, alpha]) => [word, alpha.reduce((sum, mass) => sum + mass, 0n)]));
    let witness;
    for (const [word, numerator] of wordCounts) {
      const reversed = reverse(word);
      if (word >= reversed) continue;
      const reversedNumerator = wordCounts.get(reversed);
      if (numerator !== reversedNumerator) {
        witness = { word, reverse: reversed, numerator: numerator.toString(), reverseNumerator: reversedNumerator.toString() };
        break;
      }
    }
    if (witness) {
      const denominator = BigInt(labels.length) * weights.denominator ** BigInt(length - 1);
      return { firstPositiveLength: length, denominator: denominator.toString(), witness };
    }
  }
  return { firstPositiveLength: null, zeroThroughLength: maxLength, witness: null };
}

/** Find the first cyclic-factor length with unequal forward/reverse counts. */
export function structuralOnset(labelsInput, maxLength = normalizeLabels(labelsInput).length) {
  const labels = normalizeLabels(labelsInput);
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 30) {
    throw new RangeError('maxLength must be an integer in [1, 30]');
  }
  const n = labels.length;
  const codes = Array(n).fill(0);
  for (let length = 1; length <= maxLength; length += 1) {
    const counts = new Map();
    for (let start = 0; start < n; start += 1) {
      const code = codes[start] * 2 + labels[(start + length - 1) % n];
      codes[start] = code;
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    let witness;
    const candidateCodes = new Set();
    for (const code of counts.keys()) {
      candidateCodes.add(code);
      let reversed = 0;
      for (let bit = 0; bit < length; bit += 1) reversed = reversed * 2 + ((code >> bit) & 1);
      candidateCodes.add(reversed);
    }
    for (const code of candidateCodes) {
      let reversed = 0;
      for (let bit = 0; bit < length; bit += 1) reversed = reversed * 2 + ((code >> bit) & 1);
      if (code >= reversed) continue;
      const count = counts.get(code) ?? 0;
      const reverseCount = counts.get(reversed) ?? 0;
      if (count !== reverseCount) {
        const asWord = value => value.toString(2).padStart(length, '0');
        witness = { word: asWord(code), reverse: asWord(reversed), count, reverseCount };
        break;
      }
    }
    if (witness) return { firstPositiveLength: length, witness };
  }
  return { firstPositiveLength: null, zeroThroughLength: maxLength, witness: null };
}

export function reversal(word) {
  return reverse(word);
}

export function defaultTransitionWeights() {
  return Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([key, value]) => [key, value.toString()]));
}
