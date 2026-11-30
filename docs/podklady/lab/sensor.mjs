/** Exact finite-window sensor maps on fair iid binary input strings. */

function checkRule(rule) {
  if (!Number.isInteger(rule) || rule < 0 || rule > 255) throw new RangeError('rule must be an 8-bit truth table');
}

export function applyLocalFilter(inputBits, rule) {
  checkRule(rule);
  const input = typeof inputBits === 'string' ? inputBits : [...inputBits].join('');
  if (input.length < 3 || [...input].some(bit => bit !== '0' && bit !== '1')) {
    throw new TypeError('inputBits must be a binary string of length at least 3');
  }
  let output = '';
  for (let i = 0; i + 2 < input.length; i += 1) {
    const triple = Number(input[i]) * 4 + Number(input[i + 1]) * 2 + Number(input[i + 2]);
    output += String((rule >> triple) & 1);
  }
  return output;
}

/** Enumerate all 2^(L+2) source words instead of using a state recursion. */
export function enumerateOutputCounts(rule, observedLength) {
  checkRule(rule);
  if (!Number.isInteger(observedLength) || observedLength < 1 || observedLength > 16) {
    throw new RangeError('observedLength must be an integer in [1, 16]');
  }
  const counts = Array(2 ** observedLength).fill(0);
  const sourceLength = observedLength + 2;
  for (let source = 0; source < 2 ** sourceLength; source += 1) {
    const input = source.toString(2).padStart(sourceLength, '0');
    const output = applyLocalFilter(input, rule);
    counts[Number.parseInt(output, 2)] += 1;
  }
  return counts.map((count, code) => ({
    word: code.toString(2).padStart(observedLength, '0'),
    count,
    denominator: 2 ** sourceLength,
  }));
}

export function reversalWord(word) {
  return [...word].reverse().join('');
}

export function firstObservedAsymmetry(rule, maxLength = 8) {
  checkRule(rule);
  if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 16) {
    throw new RangeError('maxLength must be an integer in [1, 16]');
  }
  for (let length = 1; length <= maxLength; length += 1) {
    const distribution = enumerateOutputCounts(rule, length);
    const counts = new Map(distribution.map(row => [row.word, row.count]));
    for (const { word, count } of distribution) {
      const reversed = reversalWord(word);
      if (word >= reversed) continue;
      const reverseCount = counts.get(reversed);
      if (count !== reverseCount) {
        return {
          firstPositiveLength: length,
          witness: { word, reverse: reversed, count, reverseCount, denominator: distribution[0].denominator },
        };
      }
    }
  }
  return { firstPositiveLength: null, zeroThroughLength: maxLength, witness: null };
}

export function enumerateWidthTwoOutputCounts(rule, observedLength) {
  if (!Number.isInteger(rule) || rule < 0 || rule > 15) throw new RangeError('width-two rule must be a 4-bit truth table');
  if (!Number.isInteger(observedLength) || observedLength < 1 || observedLength > 16) {
    throw new RangeError('observedLength must be an integer in [1, 16]');
  }
  const counts = Array(2 ** observedLength).fill(0);
  const sourceLength = observedLength + 1;
  for (let source = 0; source < 2 ** sourceLength; source += 1) {
    const input = source.toString(2).padStart(sourceLength, '0');
    let output = '';
    for (let i = 0; i < observedLength; i += 1) {
      const pair = Number(input[i]) * 2 + Number(input[i + 1]);
      output += String((rule >> pair) & 1);
    }
    counts[Number.parseInt(output, 2)] += 1;
  }
  return counts.map((count, code) => ({
    word: code.toString(2).padStart(observedLength, '0'),
    count,
    denominator: 2 ** sourceLength,
  }));
}

function firstWidthTwoAsymmetry(rule, maxLength = 3) {
  for (let length = 1; length <= maxLength; length += 1) {
    const distribution = enumerateWidthTwoOutputCounts(rule, length);
    if (hasReversalAsymmetry(distribution)) {
      const counts = new Map(distribution.map(row => [row.word, row.count]));
      const witness = distribution.find(row => row.word < reversalWord(row.word) && row.count !== counts.get(reversalWord(row.word)));
      return { firstPositiveLength: length, witness: { word: witness.word, reverse: reversalWord(witness.word), count: witness.count, reverseCount: counts.get(reversalWord(witness.word)), denominator: witness.denominator } };
    }
  }
  return { firstPositiveLength: null, zeroThroughLength: maxLength };
}

export function inspectAllTwoBitRules() {
  const rules = Array.from({ length: 16 }, (_, rule) => ({ rule, ...firstWidthTwoAsymmetry(rule, 3) }));
  return {
    contextStates: 2,
    combinedReversalRepresentationDimension: 4,
    checkedInputStringsThroughObservedLength: 3,
    ruleCount: 16,
    onsetHistogram: { 'none-through-3': rules.filter(row => row.firstPositiveLength === null).length },
    allFullyReversibleByDimensionBound: rules.every(row => row.firstPositiveLength === null),
    rules,
  };
}

export function isReversalEquivariantRule(rule) {
  checkRule(rule);
  for (let triple = 0; triple < 8; triple += 1) {
    const reversed = ((triple & 1) << 2) | (triple & 2) | ((triple & 4) >> 2);
    if (((rule >> triple) & 1) !== ((rule >> reversed) & 1)) return false;
  }
  return true;
}

export function divergenceFromCounts(distribution) {
  const counts = new Map(distribution.map(row => [row.word, row.count]));
  const denominator = distribution[0].denominator;
  let divergence = 0;
  for (const { word, count } of distribution) {
    if (count === 0) continue;
    const reverseCount = counts.get(reversalWord(word));
    if (reverseCount === 0) return Infinity;
    divergence += count / denominator * Math.log(count / reverseCount);
  }
  return divergence;
}

function hasReversalAsymmetry(distribution) {
  const counts = new Map(distribution.map(row => [row.word, row.count]));
  for (const { word, count } of distribution) {
    if (count !== counts.get(reversalWord(word))) return true;
  }
  return false;
}

export function inspectAllThreeBitRules(maxLength = 7) {
  const onsetHistogram = {};
  let irreversibleAtLengthFour = 0;
  let reversalEquivariantRuleCount = 0;
  let reversalEquivariantFailureCount = 0;
  let complementPairMismatchCount = 0;
  const exampleRule = 6; // f=1 exactly on triples 001 and 010.
  const exampleDistribution = enumerateOutputCounts(exampleRule, 4);
  const exampleCounts = new Map(exampleDistribution.map(row => [row.word, row.count]));
  const reversalL1 = exampleDistribution.reduce((sum, row) => sum + Math.abs(row.count - exampleCounts.get(reversalWord(row.word))), 0) / exampleDistribution[0].denominator;
  const example = {
    rule: exampleRule,
    truthTable: '00000110 (bit i is f(binary triple i))',
    definition: 'output 1 iff the current triple is 001 or 010',
    causalAlignment: 'Y[t] = f(X[t-2], X[t-1], X[t]); local array entry i is output time i+2',
    sourceWordsEnumerated: 2 ** 6,
    distribution: exampleDistribution,
    divergenceNatsAtLengthFour: divergenceFromCounts(exampleDistribution),
    closedFormDivergence: 'ln(27/5)/64',
    reversalL1Distance: reversalL1,
    bayesOrientationAverageAccuracy: 0.5 + 0.25 * reversalL1,
    bayesTask: 'classify whether one stationary four-output-bit block came from forward or reversed time, with equal prior probabilities and the known filter',
    singleWordPosteriorExample: { event: '0010 versus its reversal 0100', forwardPosterior: '5/11' },
  };
  const records = [];
  for (let rule = 0; rule < 256; rule += 1) {
    const onset = firstObservedAsymmetry(rule, maxLength);
    const key = onset.firstPositiveLength === null ? `none-through-${maxLength}` : String(onset.firstPositiveLength);
    onsetHistogram[key] = (onsetHistogram[key] ?? 0) + 1;
    if (hasReversalAsymmetry(enumerateOutputCounts(rule, 4))) irreversibleAtLengthFour += 1;
    const reversalEquivariant = isReversalEquivariantRule(rule);
    if (reversalEquivariant) {
      reversalEquivariantRuleCount += 1;
      if (onset.firstPositiveLength !== null) reversalEquivariantFailureCount += 1;
    }
    const complementOnset = firstObservedAsymmetry(rule ^ 255, maxLength).firstPositiveLength;
    if (complementOnset !== onset.firstPositiveLength) complementPairMismatchCount += 1;
    records.push({ rule, reversalEquivariant, ...onset });
  }
  return {
    method: 'direct enumeration of every fair iid binary source string of length L+2; no latent-state recurrence',
    filter: { inputWidth: 3, alignment: 'causal sliding window, output at t uses X[t], X[t+1], X[t+2]' },
    maxObservedLength: maxLength,
    sourceIsFairIid: true,
    example,
    allRuleSummary: {
      ruleCount: records.length,
      irreversibleAtLengthFour,
      onsetHistogram,
      reversalEquivariantRuleCount,
      reversalEquivariantFailureCount,
      complementPairMismatchCount,
      certifiedFullyReversibleRuleCount: maxLength >= 7 ? records.filter(row => row.firstPositiveLength === null).length : null,
      unclassifiedBeyondMaxLength: maxLength >= 7 ? 0 : records.filter(row => row.firstPositiveLength === null).length,
    },
    completenessCertificate: maxLength >= 7 ? {
      contextStates: 4,
      combinedReversalRepresentationDimension: 8,
      witnessLengthBound: 7,
      statement: 'For an 8-dimensional linear representation, a nonzero rational series has a nonzero word of length at most 7. Since every binary output word through length 7 was checked, rules with no witness are reversal-symmetric at every length.',
      proofSketch: 'The row vectors reachable from the initial row span a space of dimension at most 8. If the output difference vanishes for all words of lengths 0 through 7, each basis vector in the stabilized reachable span is annihilated by the final column, so the represented series is identically zero.',
    } : null,
    widthTwoCompleteScan: inspectAllTwoBitRules(),
    controls: {
      reversalEquivariantRules: records.filter(row => row.reversalEquivariant).map(row => row.rule),
      memorylessTruthTables: [0, 255, 15, 240, 51, 204, 85, 170],
      memorylessOnsets: [0, 255, 15, 240, 51, 204, 85, 170].map(rule => ({ rule, ...firstObservedAsymmetry(rule, maxLength) })),
    },
    rules: records,
  };
}
