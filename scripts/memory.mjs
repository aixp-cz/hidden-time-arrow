import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaultTransitionWeights, firstExactAsymmetry, structuralOnset } from '../lab/exact.mjs';

function rotations(word) {
  return Array.from({ length: word.length }, (_, index) => word.slice(index) + word.slice(0, index));
}

function canonicalRotation(word) {
  return rotations(word).sort()[0];
}

function balancedNecklaces(states) {
  const unique = new Set();
  for (let bits = 0; bits < 2 ** states; bits += 1) {
    const word = bits.toString(2).padStart(states, '0');
    let ones = 0;
    for (const bit of word) if (bit === '1') ones += 1;
    if (ones === states / 2) unique.add(canonicalRotation(word));
  }
  return [...unique].sort();
}

function generateBalancedNecklaces(states) {
  const output = [];
  const a = Array(states + 1).fill(0);
  function generate(t, period) {
    if (t > states) {
      if (states % period !== 0) return;
      let ones = 0;
      for (let i = 1; i <= states; i += 1) ones += a[i];
      if (ones !== states / 2) return;
      output.push(a.slice(1).join(''));
      return;
    }
    a[t] = a[t - period];
    generate(t + 1, period);
    for (let bit = a[t - period] + 1; bit <= 1; bit += 1) {
      a[t] = bit;
      generate(t + 1, t);
    }
  }
  generate(1, 1);
  return output;
}

function isAchiral(word) {
  return canonicalRotation([...word].reverse().join('')) === word;
}

function factorDifference(labels, word) {
  const reversed = [...word].reverse().join('');
  let forwardCount = 0;
  let reverseCount = 0;
  for (let start = 0; start < labels.length; start += 1) {
    let factor = '';
    for (let offset = 0; offset < word.length; offset += 1) factor += labels[(start + offset) % labels.length];
    if (factor === word) forwardCount += 1;
    if (factor === reversed) reverseCount += 1;
  }
  return { forwardCount, reverseCount };
}

export function computeMemory({ maxStates = 24, exactMaxLength = 14 } = {}) {
  if (!Number.isInteger(maxStates) || maxStates < 4 || maxStates > 24 || maxStates % 2) {
    throw new RangeError('maxStates must be even and in [4, 24]');
  }
  if (!Number.isInteger(exactMaxLength) || exactMaxLength < 1 || exactMaxLength > 16) {
    throw new RangeError('exactMaxLength must be in [1, 16]');
  }
  const exactNecklaces = [];
  const structuralByStates = [];
  for (let states = 4; states <= maxStates; states += 2) {
    const generatedLabels = generateBalancedNecklaces(states);
    if (states <= 14) {
      const bruteForceLabels = balancedNecklaces(states);
      if (generatedLabels.length !== bruteForceLabels.length || generatedLabels.some((word, index) => word !== bruteForceLabels[index])) {
        throw new Error(`FKM necklace generator disagrees with brute-force enumeration at n=${states}`);
      }
    }
    const rows = [];
    for (const labels of generatedLabels) {
      const structural = structuralOnset(labels, states);
      const achiral = isAchiral(labels);
      rows.push({ labels, achiral, ...structural });
      if (states <= 14) {
        const rational = firstExactAsymmetry(labels, exactMaxLength);
        let formula;
        if (rational.witness) {
          const factors = factorDifference(labels, rational.witness.word);
          const power = BigInt(rational.firstPositiveLength - 1);
          const predictedNumeratorDifference = (13n ** power - 5n ** power) * BigInt(factors.forwardCount - factors.reverseCount);
          const observedNumeratorDifference = BigInt(rational.witness.numerator) - BigInt(rational.witness.reverseNumerator);
          formula = {
            ...factors,
            predictedNumeratorDifference: predictedNumeratorDifference.toString(),
            observedNumeratorDifference: observedNumeratorDifference.toString(),
            matchesMonotonePathFormula: predictedNumeratorDifference === observedNumeratorDifference,
          };
        }
        exactNecklaces.push({
          labels,
          states,
          achiral,
          ...rational,
          structuralOnset: structural.firstPositiveLength,
          structuralWitness: structural.witness,
          structuralMatchesExact: rational.firstPositiveLength === structural.firstPositiveLength,
          ...(formula ? { monotonePathFormula: formula } : {}),
        });
      }
    }
    const histogram = {};
    for (const row of rows) {
      const key = row.firstPositiveLength === null ? 'none-through-state-count' : String(row.firstPositiveLength);
      histogram[key] = (histogram[key] ?? 0) + 1;
    }
    const finiteOnsets = rows.filter(row => row.firstPositiveLength !== null);
    const maximum = finiteOnsets.reduce((current, row) => Math.max(current, row.firstPositiveLength), 0);
    structuralByStates.push({
      states,
      necklaceCount: rows.length,
      achiralCount: rows.filter(row => row.achiral).length,
      histogram,
      maximumFiniteOnset: maximum || null,
      labelsAtMaximum: rows.filter(row => row.firstPositiveLength === maximum && maximum > 0).map(row => row.labels),
    });
  }

  const stretched = [];
  const source = '001011';
  for (let factor = 1; factor <= 4; factor += 1) {
    const labels = [...source].flatMap(bit => Array(factor).fill(bit)).join('');
    stretched.push({
      source,
      copiesPerSymbol: factor,
      labels,
      states: labels.length,
      structural: structuralOnset(labels, labels.length),
      exact: firstExactAsymmetry(labels, exactMaxLength),
    });
  }
  return {
    method: 'BigInt forward path counts on n<=14, cross-checked against cyclic factor counts; transition weights 13:5:2 and denominator n*20^(L-1)',
    structuralClaim: 'At the shortest reversal-asymmetric block length L, all nonmonotone hidden paths depend on shorter block statistics; the remaining probability difference is (13^(L-1)-5^(L-1)) times the cyclic factor-count difference over the common numerator denominator.',
    parameters: { transitionWeights: defaultTransitionWeights(), stationary: 'uniform', emissionNoise: 0 },
    scope: {
      balancedNecklaces: `even state counts 4 through ${maxStates}`,
      exactArithmeticThroughStates: Math.min(maxStates, 14),
      exactMaxLength,
      factorCountArithmeticThroughFullStateCount: true,
      necklaceCountThrough14: exactNecklaces.length,
    },
    exactComparison: {
      matchCount: exactNecklaces.filter(row => row.structuralMatchesExact).length,
      mismatchCount: exactNecklaces.filter(row => !row.structuralMatchesExact).length,
      monotoneFormulaMatchCount: exactNecklaces.filter(row => row.monotonePathFormula?.matchesMonotonePathFormula ?? true).length,
      monotoneFormulaMismatchCount: exactNecklaces.filter(row => row.monotonePathFormula && !row.monotonePathFormula.matchesMonotonePathFormula).length,
      onsetHistogram: Object.fromEntries(Object.entries(exactNecklaces.reduce((acc, row) => {
        const key = row.firstPositiveLength === null ? 'none-through-exact-maxLength' : String(row.firstPositiveLength);
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      }, {})).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))),
    },
    structuralByStates,
    exactNecklaces,
    stretchedReferenceFamily: { definition: 'replace each symbol of 001011 by k consecutive copies', records: stretched },
  };
}

export async function writeMemory(options = {}) {
  const result = computeMemory(options);
  await mkdir(resolve('results'), { recursive: true });
  await writeFile(resolve('results/memory.json'), `${JSON.stringify(result, null, 2)}\n`);
  return {
    path: 'results/memory.json',
    exactNecklaceCount: result.scope.necklaceCountThrough14,
    exactOnsetHistogram: result.exactComparison.onsetHistogram,
    stateCounts: result.structuralByStates.length,
    structuralFormula: result.structuralClaim,
  };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const result = await writeMemory();
    runtimeProcess.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
