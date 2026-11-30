import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { certifyReversalSymmetry, ringAutomaton } from '../lab/reversal.mjs';

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(random, minimum, maximum) {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

function dot(left, right) {
  return left.reduce((sum, value, i) => sum + value * right[i], 0n);
}

function rowTimesMatrix(row, matrix) {
  const result = Array(matrix.length).fill(0n);
  for (let i = 0; i < matrix.length; i += 1) {
    if (row[i] === 0n) continue;
    for (let j = 0; j < matrix.length; j += 1) result[j] += row[i] * matrix[i][j];
  }
  return result;
}

function wordAt(code, length) {
  return code.toString(2).padStart(length, '0');
}

/** Independent direct product alpha*M_w*eta, recomputed for every word. */
function directWeight(matrices, initial, final, word) {
  let row = initial.slice();
  for (const symbol of word) row = rowTimesMatrix(row, matrices[Number(symbol)]);
  return dot(row, final);
}

function bruteFirstWitness(model) {
  const n = model.initial.length;
  const maximumLength = 2 * n - 1;
  for (let length = 0; length <= maximumLength; length += 1) {
    for (let code = 0; code < 2 ** length; code += 1) {
      const word = length === 0 ? '' : wordAt(code, length);
      const reverse = [...word].reverse().join('');
      const forwardNumerator = directWeight(model.matrices, model.initial, model.final, word);
      const reverseNumerator = directWeight(model.matrices, model.initial, model.final, reverse);
      if (forwardNumerator !== reverseNumerator) {
        return { word, reverse, forwardNumerator, reverseNumerator, differenceNumerator: forwardNumerator - reverseNumerator };
      }
    }
  }
  return null;
}

function gcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

function fraction(numerator, denominator = 1n) {
  if (denominator === 0n) throw new RangeError('zero denominator');
  if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
  if (numerator === 0n) return { n: 0n, d: 1n };
  const divisor = gcd(numerator, denominator);
  return { n: numerator / divisor, d: denominator / divisor };
}

function fAdd(a, b) { return fraction(a.n * b.d + b.n * a.d, a.d * b.d); }
function fSub(a, b) { return fraction(a.n * b.d - b.n * a.d, a.d * b.d); }
function fMul(a, b) { return fraction(a.n * b.n, a.d * b.d); }
function fDiv(a, b) { return fraction(a.n * b.d, a.d * b.n); }

/** Exact rational Gaussian rank, independent of the certifier's fraction-free basis routine. */
function rationalRank(integerRows) {
  if (integerRows.length === 0) return 0;
  const rows = integerRows.map(row => row.map(value => fraction(value)));
  const columns = rows[0].length;
  let pivotRow = 0;
  for (let column = 0; column < columns && pivotRow < rows.length; column += 1) {
    let selected = pivotRow;
    while (selected < rows.length && rows[selected][column].n === 0n) selected += 1;
    if (selected === rows.length) continue;
    [rows[pivotRow], rows[selected]] = [rows[selected], rows[pivotRow]];
    const pivot = rows[pivotRow][column];
    for (let j = column; j < columns; j += 1) rows[pivotRow][j] = fDiv(rows[pivotRow][j], pivot);
    for (let i = 0; i < rows.length; i += 1) {
      if (i === pivotRow || rows[i][column].n === 0n) continue;
      const factor = rows[i][column];
      for (let j = column; j < columns; j += 1) rows[i][j] = fSub(rows[i][j], fMul(factor, rows[pivotRow][j]));
    }
    pivotRow += 1;
  }
  return pivotRow;
}

function transpose(matrix) {
  return matrix.map((row, i) => row.map((_, j) => matrix[j][i]));
}

function blockDiagonal(left, right) {
  const n = left.length;
  const out = Array.from({ length: 2 * n }, () => Array(2 * n).fill(0n));
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
    out[i][j] = left[i][j];
    out[n + i][n + j] = right[i][j];
  }
  return out;
}

function multiplyMatrices(left, right) {
  const n = left.length;
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => {
    let sum = 0n;
    for (let k = 0; k < n; k += 1) sum += left[i][k] * right[k][j];
    return sum;
  }));
}

function initialCombined(model) { return [...model.initial, ...model.final]; }
function finalCombined(model) { return [...model.final, ...model.initial.map(value => -value)]; }

function combinedSymbolMatrices(model) {
  return model.matrices.map(matrix => blockDiagonal(matrix, transpose(matrix)));
}

function rowThroughWord(initial, matrices, word) {
  let row = initial.slice();
  for (const symbol of word) row = rowTimesMatrix(row, matrices[Number(symbol)]);
  return row;
}

function independentReachableRank(model) {
  const n = model.initial.length;
  const bound = 2 * n - 1;
  const matrices = combinedSymbolMatrices(model);
  const start = initialCombined(model);
  const rows = [];
  for (let length = 0; length <= bound; length += 1) {
    for (let code = 0; code < 2 ** length; code += 1) {
      rows.push(rowThroughWord(start, matrices, length === 0 ? '' : wordAt(code, length)));
    }
  }
  return rationalRank(rows);
}

function encodeModel({ matrices, initial, final, denominatorOffset = 1n, denominatorPerSymbol = 1n }) {
  return {
    matrices: matrices.map(matrix => matrix.map(row => row.map(BigInt))),
    initial: initial.map(BigInt),
    final: final.map(BigInt),
    denominatorOffset: BigInt(denominatorOffset),
    denominatorPerSymbol: BigInt(denominatorPerSymbol),
  };
}

function randomCase(random, index) {
  const n = 1 + (index % 4);
  const matrices = Array.from({ length: 2 }, () => Array.from({ length: n }, () => Array.from({ length: n }, () => BigInt(randomInt(random, -2, 2)))));
  let initial = Array.from({ length: n }, () => BigInt(randomInt(random, -2, 2)));
  let final = Array.from({ length: n }, () => BigInt(randomInt(random, -2, 2)));
  if (index % 11 === 0) initial = Array(n).fill(0n);
  if (index % 13 === 0) final = Array(n).fill(0n);
  return { id: `random-${index}`, family: 'generic-integer', model: encodeModel({ matrices, initial, final, denominatorOffset: 1 + (index % 5), denominatorPerSymbol: 1 + (index % 3) }) };
}

function symmetricMatrix(random, n) {
  const matrix = Array.from({ length: n }, () => Array(n).fill(0n));
  for (let i = 0; i < n; i += 1) for (let j = i; j < n; j += 1) {
    const value = BigInt(randomInt(random, -2, 2));
    matrix[i][j] = value;
    matrix[j][i] = value;
  }
  return matrix;
}

function matrixInverseUnipotent(upperN) {
  const n = upperN.length;
  let power = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i === j ? 1n : 0n));
  let inverse = power.map(row => row.slice());
  for (let k = 1; k < n; k += 1) {
    power = multiplyMatrices(power, upperN);
    const sign = k % 2 ? -1n : 1n;
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) inverse[i][j] += sign * power[i][j];
  }
  return inverse;
}

function transformedReversibleCase(random, index) {
  const n = 2 + (index % 3);
  const matrices = [symmetricMatrix(random, n), symmetricMatrix(random, n)];
  let vector = Array.from({ length: n }, () => BigInt(randomInt(random, -2, 2)));
  if (vector.every(value => value === 0n)) vector[0] = 1n;
  const upperN = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j > i ? BigInt(randomInt(random, -1, 1)) : 0n));
  const S = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1n : 0n) + upperN[i][j]));
  const inverse = matrixInverseUnipotent(upperN);
  const transformed = matrices.map(matrix => multiplyMatrices(multiplyMatrices(inverse, matrix), S));
  const initial = Array.from({ length: n }, (_, j) => vector.reduce((sum, value, i) => sum + value * S[i][j], 0n));
  const final = inverse.map(row => dot(row, vector));
  return {
    id: `unimodular-${index}`,
    family: 'basis-transformed-reversible',
    model: encodeModel({ matrices: transformed, initial, final, denominatorOffset: 1n, denominatorPerSymbol: 1n }),
    sourceSymmetric: true,
    basisS: S,
    transformedMatricesNonsymmetric: transformed.some(matrix => matrix.some((row, i) => row.some((value, j) => value !== matrix[j][i]))),
    boundariesUnequal: initial.some((value, i) => value !== final[i]),
  };
}

function qualifiedTransformedReversibleCase(random, index) {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const candidate = transformedReversibleCase(random, index);
    if (candidate.transformedMatricesNonsymmetric && candidate.boundariesUnequal) return candidate;
  }
  throw new Error(`could not generate non-symmetric transformed reversible case ${index}`);
}

function plainSymmetricCase(random, index) {
  const n = 1 + (index % 4);
  const matrices = [symmetricMatrix(random, n), symmetricMatrix(random, n)];
  const boundary = Array.from({ length: n }, () => BigInt(randomInt(random, -2, 2)));
  return { id: `symmetric-${index}`, family: 'symmetric-generators-equal-boundary', model: encodeModel({ matrices, initial: boundary, final: boundary }) };
}

function edgeCases() {
  return [
    { id: 'one-state-zero', family: 'one-state', model: encodeModel({ matrices: [[[0n]], [[-2n]]], initial: [0n], final: [0n] }) },
    { id: 'one-state-alpha-zero', family: 'zero-boundary', model: encodeModel({ matrices: [[[1n]], [[-1n]]], initial: [0n], final: [3n] }) },
    { id: 'one-state-eta-zero', family: 'zero-boundary', model: encodeModel({ matrices: [[[2n]], [[-1n]]], initial: [-2n], final: [0n] }) },
    { id: 'one-state-scalar', family: 'one-state', model: encodeModel({ matrices: [[[2n]], [[-3n]]], initial: [2n], final: [-5n], denominatorOffset: 3n, denominatorPerSymbol: 7n }) },
  ];
}

function ringWrapperCases() {
  return [
    { id: 'ring-n3-deterministic', family: 'integer-ring-wrapper', model: ringAutomaton('001') },
    { id: 'ring-n4-deterministic', family: 'integer-ring-wrapper', model: ringAutomaton('0011') },
    { id: 'ring-n3-noise-third', family: 'integer-ring-wrapper', model: ringAutomaton('001', { noiseNumerator: 1n, noiseDenominator: 3n }) },
    { id: 'ring-n4-noise-half', family: 'integer-ring-wrapper', model: ringAutomaton('0011', { noiseNumerator: 1n, noiseDenominator: 2n }) },
    { id: 'ring-n4-equilibrium', family: 'integer-ring-wrapper', model: ringAutomaton('0011', { clockwise: 9, counterclockwise: 9, stay: 2 }) },
    { id: 'ring-reference-chiral', family: 'integer-ring-wrapper', model: ringAutomaton('001011') },
    { id: 'ring-reference-chiral-noise-third', family: 'integer-ring-wrapper', model: ringAutomaton('001011', { noiseNumerator: 1n, noiseDenominator: 3n }) },
  ];
}

function checkCase(testCase) {
  const { model } = testCase;
  const independentWitness = bruteFirstWitness(model);
  const certificate = certifyReversalSymmetry(model);
  const expectedStatus = independentWitness ? 'witness' : 'certified';
  const checks = {
    statusMatches: certificate.status === expectedStatus,
    witnessMatches: independentWitness === null ? certificate.status === 'certified' : certificate.status === 'witness'
      && certificate.witness.word === independentWitness.word
      && certificate.witness.reverse === independentWitness.reverse
      && certificate.witness.forwardNumerator === independentWitness.forwardNumerator
      && certificate.witness.reverseNumerator === independentWitness.reverseNumerator
      && certificate.witness.differenceNumerator === independentWitness.differenceNumerator
      && certificate.witness.denominator === model.denominatorOffset * (model.denominatorPerSymbol ** BigInt(independentWitness.word.length)),
  };
  let reachableRank = null;
  let certifiedRankMatches = null;
  if (certificate.status === 'certified') {
    reachableRank = independentReachableRank(model);
    certifiedRankMatches = reachableRank === certificate.rank;
  }
  if (testCase.family === 'basis-transformed-reversible') {
    checks.generallyNonsymmetricAfterTransform = testCase.transformedMatricesNonsymmetric;
    checks.boundariesUnequalAfterTransform = testCase.boundariesUnequal;
  }
  return {
    id: testCase.id,
    family: testCase.family,
    dimension: model.initial.length,
    certificateStatus: certificate.status,
    bruteStatus: expectedStatus,
    witnessLength: independentWitness?.word.length ?? null,
    witness: independentWitness ? {
      word: independentWitness.word,
      reverse: independentWitness.reverse,
      forwardNumerator: independentWitness.forwardNumerator.toString(),
      reverseNumerator: independentWitness.reverseNumerator.toString(),
      differenceNumerator: independentWitness.differenceNumerator.toString(),
    } : null,
    certificateRank: certificate.rank,
    independentlyComputedReachableRank: reachableRank,
    candidatesExamined: certificate.candidatesExamined,
    checks,
    passed: Object.values(checks).every(value => value === true) && (certifiedRankMatches === null || certifiedRankMatches),
    ...(reachableRank === null ? {} : { certifiedRankMatches }),
  };
}

export function runAudit({ seed = 0x5eedc0de, randomCount = 60, symmetricCount = 16, transformedCount = 32 } = {}) {
  const random = randomGenerator(seed);
  const cases = [...edgeCases(), ...ringWrapperCases()];
  for (let i = 0; i < randomCount; i += 1) cases.push(randomCase(random, i));
  for (let i = 0; i < symmetricCount; i += 1) cases.push(plainSymmetricCase(random, i));
  for (let i = 0; i < transformedCount; i += 1) cases.push(qualifiedTransformedReversibleCase(random, i));
  const records = cases.map(checkCase);
  const failures = records.filter(record => !record.passed);
  return {
    method: 'independent BigInt direct products over all short words, with separate rational row-rank elimination for certified reachable spaces',
    parameters: { seed: `0x${seed.toString(16)}`, randomCount, symmetricCount, transformedCount, maximumDimension: 4, checkedWordLengthBound: '2n-1' },
    caseCount: records.length,
    passedCount: records.length - failures.length,
    failedCount: failures.length,
    familyCounts: Object.fromEntries([...new Set(records.map(row => row.family))].map(family => [family, records.filter(row => row.family === family).length])),
    witnessCases: records.filter(row => row.certificateStatus === 'witness').length,
    certifiedCases: records.filter(row => row.certificateStatus === 'certified').length,
    transformedCasesWithNonsymmetricMatrices: records.filter(row => row.family === 'basis-transformed-reversible' && row.checks.generallyNonsymmetricAfterTransform).length,
    transformedCasesWithUnequalBoundaryVectors: records.filter(row => row.family === 'basis-transformed-reversible' && row.checks.boundariesUnequalAfterTransform).length,
    witnessLengthHistogram: records.reduce((histogram, row) => {
      if (row.witnessLength !== null) histogram[row.witnessLength] = (histogram[row.witnessLength] ?? 0) + 1;
      return histogram;
    }, {}),
    failures,
    records,
  };
}

export async function writeAudit(options = {}) {
  const result = runAudit(options);
  await mkdir(resolve('results'), { recursive: true });
  await writeFile(resolve('results/reversal-audit.json'), `${JSON.stringify(result, null, 2)}\n`);
  return {
    path: 'results/reversal-audit.json',
    caseCount: result.caseCount,
    failedCount: result.failedCount,
    witnessCases: result.witnessCases,
    certifiedCases: result.certifiedCases,
    transformedNonsymmetricCases: result.transformedCasesWithNonsymmetricMatrices,
  };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const result = await writeAudit();
    runtimeProcess.stdout.write(`${JSON.stringify(result)}\n`);
    if (result.failedCount) runtimeProcess.exitCode = 1;
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
