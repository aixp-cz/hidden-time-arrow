/**
 * Exact reversal certificates for finite weighted automata.
 *
 * Given A(w) = alpha M_w eta / (denominatorOffset * denominatorPerSymbol^|w|),
 * the reversed-word weight is eta^T M_w^T alpha^T with the same denominator.
 * The block-diagonal representation recognizes their difference. Exact
 * reachable-row closure decides whether that difference vanishes for every
 * word; a nonzero row functional returns a shortest shortlex witness.
 */

function asBigIntVector(vector, name) {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new TypeError(name + ' must be a non-empty array of BigInt values');
  }
  const copied = [];
  for (let i = 0; i < vector.length; i += 1) {
    if (typeof vector[i] !== 'bigint') throw new TypeError(name + ' must contain only BigInt values');
    copied.push(vector[i]);
  }
  return copied;
}

function asBigIntMatrices(matrices) {
  if (!Array.isArray(matrices) || matrices.length !== 2) {
    throw new TypeError('matrices must contain exactly two symbol matrices');
  }
  const dimension = matrices[0]?.length;
  if (!Number.isInteger(dimension) || dimension < 1) throw new TypeError('matrices must be non-empty square arrays');
  const copiedMatrices = [];
  for (let symbol = 0; symbol < matrices.length; symbol += 1) {
    const matrix = matrices[symbol];
    if (!Array.isArray(matrix) || matrix.length !== dimension) {
      throw new RangeError('all symbol matrices must have the same square dimension');
    }
    const copied = [];
    for (let i = 0; i < dimension; i += 1) {
      const row = matrix[i];
      if (!Array.isArray(row) || row.length !== dimension) throw new RangeError('all symbol matrices must be square');
      const copiedRow = [];
      for (let j = 0; j < dimension; j += 1) {
        if (typeof row[j] !== 'bigint') throw new TypeError('matrix entries must be BigInt values');
        copiedRow.push(row[j]);
      }
      copied.push(copiedRow);
    }
    copiedMatrices.push(copied);
  }
  return { matrices: copiedMatrices, dimension };
}

function dot(left, right) {
  let sum = 0n;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * right[i];
  return sum;
}

function rowTimesMatrix(row, matrix) {
  const out = Array(matrix.length).fill(0n);
  for (let i = 0; i < row.length; i += 1) {
    if (row[i] === 0n) continue;
    for (let j = 0; j < out.length; j += 1) out[j] += row[i] * matrix[i][j];
  }
  return out;
}

function transpose(matrix) {
  return matrix.map((row, i) => row.map((_, j) => matrix[j][i]));
}

function greatestCommonDivisor(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function primitiveVector(vector) {
  let divisor = 0n;
  for (const value of vector) {
    if (value !== 0n) divisor = divisor === 0n ? (value < 0n ? -value : value) : greatestCommonDivisor(divisor, value);
  }
  if (divisor === 0n) return vector;
  const sign = vector.find(value => value !== 0n) < 0n ? -1n : 1n;
  return vector.map(value => (value / divisor) * sign);
}

/** Fraction-free row-echelon reduction; all operations stay in exact integers. */
function reduceAgainstBasis(vector, basis) {
  let reduced = vector.slice();
  for (const entry of basis) {
    const factor = reduced[entry.pivot];
    if (factor === 0n) continue;
    const pivotValue = entry.row[entry.pivot];
    reduced = primitiveVector(reduced.map((value, i) => pivotValue * value - factor * entry.row[i]));
  }
  return reduced;
}

function firstNonzero(vector) {
  return vector.findIndex(value => value !== 0n);
}

function embeddedMatrices(matrices) {
  const n = matrices[0].length;
  return matrices.map(matrix => {
    const reversed = transpose(matrix);
    const combined = Array.from({ length: 2 * n }, () => Array(2 * n).fill(0n));
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        combined[i][j] = matrix[i][j];
        combined[n + i][n + j] = reversed[i][j];
      }
    }
    return combined;
  });
}

/**
 * Certify A(w)=A(reverse(w)) for every binary word, or return the shortest
 * shortlex counterexample. Optional common-denominator metadata is
 * denominatorOffset * denominatorPerSymbol^|w|. The representation may be a
 * signed weighted series; probability semantics are not required.
 *
 * The combined representation has dimension 2n. Reachable row vectors are
 * explored breadth-first. A dependent vector is safely pruned because all of
 * its symbol extensions are linear combinations of extensions already queued.
 * If all reachable vectors annihilate the final functional, reversal symmetry
 * holds for all words; the search visits at most 2*rank+1 candidates.
 */
export function certifyReversalSymmetry({
  matrices,
  initial,
  final,
  denominatorOffset = 1n,
  denominatorPerSymbol = 1n,
}) {
  const parsed = asBigIntMatrices(matrices);
  const n = parsed.dimension;
  const alpha = asBigIntVector(initial, 'initial');
  const eta = asBigIntVector(final, 'final');
  if (alpha.length !== n || eta.length !== n) throw new RangeError('initial and final vector dimensions must match the matrices');
  if (typeof denominatorOffset !== 'bigint' || denominatorOffset <= 0n) {
    throw new TypeError('denominatorOffset must be a positive BigInt');
  }
  if (typeof denominatorPerSymbol !== 'bigint' || denominatorPerSymbol <= 0n) {
    throw new TypeError('denominatorPerSymbol must be a positive BigInt');
  }

  const [matrix0, matrix1] = embeddedMatrices(parsed.matrices);
  const initialRow = [...alpha, ...eta];
  const finalColumn = [...eta, ...alpha.map(value => -value)];
  const initialDifference = dot(initialRow, finalColumn);
  if (initialDifference !== 0n) {
    return {
      status: 'witness',
      dimension: 2 * n,
      rank: 0,
      candidatesExamined: 1,
      witness: {
        word: '',
        reverse: '',
        forwardNumerator: dot(alpha, eta),
        reverseNumerator: dot(eta, alpha),
        differenceNumerator: initialDifference,
        denominator: denominatorOffset,
      },
    };
  }

  if (initialRow.every(value => value === 0n)) {
    return { status: 'certified', dimension: 2 * n, rank: 0, candidatesExamined: 1, basisWords: [] };
  }

  const initialReduced = reduceAgainstBasis(initialRow, []);
  const initialPivot = firstNonzero(initialReduced);
  const basis = [{ pivot: initialPivot, row: initialReduced, word: '' }];
  const queue = [{ vector: initialRow, word: '' }];
  let cursor = 0;
  let candidatesExamined = 1;

  while (cursor < queue.length) {
    const current = queue[cursor++];
    for (const [symbol, matrix] of [['0', matrix0], ['1', matrix1]]) {
      const candidate = rowTimesMatrix(current.vector, matrix);
      const word = current.word + symbol;
      candidatesExamined += 1;

      const forwardNumerator = dot(candidate.slice(0, n), eta);
      const reversedNumerator = dot(candidate.slice(n), alpha);
      if (forwardNumerator !== reversedNumerator) {
        return {
          status: 'witness',
          dimension: 2 * n,
          rank: basis.length,
          candidatesExamined,
          witness: {
            word,
            reverse: [...word].reverse().join(''),
            forwardNumerator,
            reverseNumerator: reversedNumerator,
            differenceNumerator: forwardNumerator - reversedNumerator,
            denominator: denominatorOffset * (denominatorPerSymbol ** BigInt(word.length)),
          },
        };
      }

      const reduced = reduceAgainstBasis(candidate, basis);
      const pivot = firstNonzero(reduced);
      if (pivot < 0) continue;
      const entry = { pivot, row: reduced, word };
      basis.push(entry);
      basis.sort((a, b) => a.pivot - b.pivot);
      queue.push({ vector: candidate, word });
    }
  }

  return {
    status: 'certified',
    dimension: 2 * n,
    rank: basis.length,
    candidatesExamined,
    basisWords: basis.map(entry => entry.word),
  };
}

/** Integer-weighted nearest-neighbor ring; outputs the current site's label. */
export function ringAutomaton(labels, {
  clockwise = 13,
  counterclockwise = 5,
  stay = 2,
  noiseNumerator = 0n,
  noiseDenominator = 1n,
} = {}) {
  const bits = typeof labels === 'string' ? [...labels].map(Number) : Array.isArray(labels) ? labels.map(Number) : null;
  if (!bits || bits.length < 3 || bits.some(bit => bit !== 0 && bit !== 1)) {
    throw new TypeError('labels must be a binary string or array with at least three sites');
  }
  const weights = [clockwise, counterclockwise, stay].map((value, index) => {
    if (typeof value === 'bigint') {
      if (value < 0n) throw new RangeError('transition weights must be nonnegative');
      return value;
    }
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('transition weights must be nonnegative safe integers');
    return BigInt(value);
  });
  const [cw, ccw, hold] = weights;
  const totalWeight = cw + ccw + hold;
  if (totalWeight === 0n) throw new RangeError('at least one transition weight must be positive');
  const asNoiseInteger = (value, name) => {
    if (typeof value === 'bigint') return value;
    if (Number.isSafeInteger(value)) return BigInt(value);
    throw new TypeError(name + ' must be a nonnegative integer');
  };
  const noiseNum = asNoiseInteger(noiseNumerator, 'noiseNumerator');
  const noiseDen = asNoiseInteger(noiseDenominator, 'noiseDenominator');
  if (noiseNum < 0n || noiseDen <= 0n || noiseNum > noiseDen) throw new RangeError('noise must satisfy 0 <= numerator <= positive denominator');

  const n = bits.length;
  const transition = Array.from({ length: n }, () => Array(n).fill(0n));
  for (let state = 0; state < n; state += 1) {
    transition[state][(state + 1) % n] += cw;
    transition[state][(state + n - 1) % n] += ccw;
    transition[state][state] += hold;
  }
  const matrices = [0, 1].map(bit => transition.map((row, state) => {
    const emissionWeight = bits[state] === bit ? noiseDen - noiseNum : noiseNum;
    return row.map(weight => weight * emissionWeight);
  }));
  return {
    matrices,
    initial: Array(n).fill(1n),
    final: Array(n).fill(1n),
    denominatorOffset: BigInt(n),
    denominatorPerSymbol: totalWeight * noiseDen,
  };
}

/** Fair iid input, with y_t=f(x_t,x_{t+1},x_{t+2}) for an 8-bit truth table. */
export function sensorAutomaton(rule) {
  if (!Number.isInteger(rule) || rule < 0 || rule > 255) throw new RangeError('rule must be an 8-bit truth table');
  const matrices = [0, 1].map(() => Array.from({ length: 4 }, () => Array(4).fill(0n)));
  for (let context = 0; context < 4; context += 1) {
    const first = context >> 1;
    const second = context & 1;
    for (let next = 0; next < 2; next += 1) {
      const triple = (first << 2) | (second << 1) | next;
      const emitted = (rule >> triple) & 1;
      const nextContext = (second << 1) | next;
      matrices[emitted][context][nextContext] += 1n;
    }
  }
  return {
    matrices,
    initial: Array(4).fill(1n),
    final: Array(4).fill(1n),
    denominatorOffset: 4n,
    denominatorPerSymbol: 2n,
  };
}

/** Fair iid input, with y_t=g(x_t,x_{t+1}) for a 4-bit truth table. */
export function pairSensorAutomaton(rule) {
  if (!Number.isInteger(rule) || rule < 0 || rule > 15) throw new RangeError('rule must be a 4-bit truth table');
  const matrices = [0, 1].map(() => Array.from({ length: 2 }, () => Array(2).fill(0n)));
  for (let current = 0; current < 2; current += 1) {
    for (let next = 0; next < 2; next += 1) {
      const pair = (current << 1) | next;
      const emitted = (rule >> pair) & 1;
      matrices[emitted][current][next] += 1n;
    }
  }
  return {
    matrices,
    initial: Array(2).fill(1n),
    final: Array(2).fill(1n),
    denominatorOffset: 2n,
    denominatorPerSymbol: 2n,
  };
}
