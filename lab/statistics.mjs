const reverse = word => [...word].reverse().join('');

function validateRecord(record, length) {
  if (typeof record !== 'string' || !/^[01]*$/.test(record)) throw new TypeError('record must be a binary string');
  if (!Number.isInteger(length) || length < 1 || length > 16) throw new RangeError('length must be an integer in [1, 16]');
  if (record.length < length) throw new RangeError('record is shorter than the requested word length');
}

export function countWords(record, length, { pseudocount = 0 } = {}) {
  validateRecord(record, length);
  if (!Number.isFinite(pseudocount) || pseudocount < 0) {
    throw new RangeError('pseudocount must be a finite nonnegative number');
  }

  const blockCount = record.length - length + 1;
  const counts = Object.fromEntries(Array.from({ length: 2 ** length }, (_, code) => [
    code.toString(2).padStart(length, '0'), 0,
  ]));
  for (let start = 0; start < blockCount; start += 1) {
    counts[record.slice(start, start + length)] += 1;
  }

  const denominator = blockCount + pseudocount * (2 ** length);
  const words = Object.keys(counts).sort().map(word => ({
    word,
    count: counts[word],
    probability: (counts[word] + pseudocount) / denominator,
  }));

  let rawPlugInD = 0;
  let smoothedD = 0;
  const missingReversePairDetails = [];
  for (const word of Object.keys(counts).sort()) {
    const rev = reverse(word);
    if (word > rev) continue;
    const forwardCount = counts[word];
    const reverseCount = counts[rev];
    if (word !== rev && ((forwardCount === 0) !== (reverseCount === 0))) {
      missingReversePairDetails.push({
        word,
        reverse: rev,
        observed: forwardCount > 0 ? word : rev,
        absent: forwardCount === 0 ? word : rev,
      });
    }

    if (word === rev) continue;
    const forwardMass = forwardCount / blockCount;
    const reverseMass = reverseCount / blockCount;
    if (forwardMass === 0 && reverseMass === 0) continue;
    if (forwardMass > 0 && reverseMass === 0) rawPlugInD = Infinity;
    else if (reverseMass > 0 && forwardMass === 0) rawPlugInD = Infinity;
    else if (Number.isFinite(rawPlugInD)) rawPlugInD += (forwardMass - reverseMass) * Math.log(forwardMass / reverseMass);

    const smoothForward = (forwardCount + pseudocount) / denominator;
    const smoothReverse = (reverseCount + pseudocount) / denominator;
    if (smoothForward > 0 && smoothReverse > 0) {
      smoothedD += (smoothForward - smoothReverse) * Math.log(smoothForward / smoothReverse);
    }
  }

  return {
    length,
    recordLength: record.length,
    blockCount,
    pseudocount,
    rawPlugInD,
    rawPlugInInfinite: !Number.isFinite(rawPlugInD),
    smoothedD: pseudocount === 0 ? rawPlugInD : smoothedD,
    smoothedDInfinite: !Number.isFinite(pseudocount === 0 ? rawPlugInD : smoothedD),
    missingReversePairs: missingReversePairDetails.length,
    missingReversePairDetails,
    wordCounts: counts,
    words,
  };
}

export function signedWitness(record) {
  validateRecord(record, 4);
  let forward = 0;
  let reverseCount = 0;
  const blockCount = record.length - 3;
  for (let start = 0; start < blockCount; start += 1) {
    const word = record.slice(start, start + 4);
    if (word === '0010') forward += 1;
    else if (word === '0100') reverseCount += 1;
  }
  return {
    forwardCount: forward,
    reverseCount,
    blockCount,
    signedMean: (forward - reverseCount) / blockCount,
  };
}
