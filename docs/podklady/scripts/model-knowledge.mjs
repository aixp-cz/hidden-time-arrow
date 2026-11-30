import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRing, wordDistribution, divergence } from '../lab/core.mjs';

function spin(bit) {
  return 1 - 2 * Number(bit);
}

function correlation(model, lag) {
  const distribution = wordDistribution(model, lag + 1);
  return distribution.reduce((sum, { word, probability }) =>
    sum + probability * spin(word[0]) * spin(word[lag]), 0);
}

function maxD(model, maxLength = 8) {
  const values = [];
  for (let length = 1; length <= maxLength; length += 1) {
    values.push({ length, D: divergence(wordDistribution(model, length)) });
  }
  return values;
}

function maxDistributionDifference(modelA, modelB, maxLength = 8) {
  let maximum = 0;
  for (let length = 1; length <= maxLength; length += 1) {
    const a = wordDistribution(modelA, length);
    const b = wordDistribution(modelB, length);
    for (let i = 0; i < a.length; i += 1) {
      maximum = Math.max(maximum, Math.abs(a[i].probability - b[i].probability));
    }
  }
  return maximum;
}

export function runModelKnowledgeCheck() {
  const stay = 0.1;
  const moveTotal = 1 - stay;
  const biases = [0, 0.2, 0.4, 0.6, 0.8];
  const clustered = [];
  const alternating = [];
  const alternatingModels = [];

  for (const absBias of biases) {
    const p = (moveTotal + absBias) / 2;
    const q = (moveTotal - absBias) / 2;
    const cluster = createRing({ labels: [0,0,0,1,1,1], p, q, stay });
    const c1 = correlation(cluster, 1);
    const c2 = correlation(cluster, 2);
    const recoveredStay = (3 * c1 - 1) / 2;
    const biasSquared = (1 + 2 * recoveredStay ** 2 - 3 * c2) / 2;
    const recoveredAbsBias = biasSquared < 1e-14 ? 0 : Math.sqrt(biasSquared);
    const dProfile = maxD(cluster);
    assert.ok(Math.abs(c1 - (1 + 2 * stay) / 3) < 1e-14);
    assert.ok(Math.abs(c2 - ((1 + 2 * stay ** 2) / 3 - 2 * absBias ** 2 / 3)) < 1e-14);
    assert.ok(Math.abs(recoveredStay - stay) < 1e-13);
    assert.ok(Math.abs(recoveredAbsBias - absBias) < 1e-13);
    assert.ok(dProfile.every(row => Math.abs(row.D) < 2e-13));
    clustered.push({ absBias, p, q, c1, c2, recoveredStay, recoveredAbsBias, maxDLength8: Math.max(...dProfile.map(x => Math.abs(x.D))) });

    const alt = createRing({ labels: [0,1,0,1,0,1], p, q, stay });
    alternatingModels.push(alt);
    alternating.push({
      absBias,
      p,
      q,
      c1: correlation(alt, 1),
      c2: correlation(alt, 2),
      dProfile: maxD(alt),
    });
  }

  const baseline = alternatingModels[0];
  const maxAlternatingDistributionDifference = Math.max(...alternatingModels.slice(1).map(model =>
    maxDistributionDifference(baseline, model, 8)));
  assert.ok(maxAlternatingDistributionDifference < 2e-14);
  assert.ok(alternating.every(row => Math.abs(row.c1 - (2 * stay - 1)) < 1e-14));
  assert.ok(alternating.every(row => Math.abs(row.c2 - (2 * stay - 1) ** 2) < 1e-14));
  assert.ok(alternating.every(row => row.dProfile.every(item => Math.abs(item.D) < 2e-13)));

  return {
    status: 'passed',
    setup: { stationaryHiddenRing: true, observationNoise: 0, stay, moveTotal, maxWordLengthChecked: 8 },
    clusteredLabels: '000111',
    clusteredFormula: {
      C1: '(1+2s)/3',
      C2: '(1+2s^2)/3 - (2/3)b^2',
      inversion: 's=(3*C1-1)/2; |b|=sqrt((1+2*s^2-3*C2)/2)',
    },
    clusteredResults: clustered,
    alternatingLabels: '010101',
    alternatingFormula: { C1: '2s-1', C2: '(2s-1)^2', note: 'All word distributions depend on p+q and s, not on p-q.' },
    alternatingResults: alternating,
    maxAlternatingDistributionDifferenceThroughL8: maxAlternatingDistributionDifference,
    checks: [
      'autocorrelation formulas against exact enumerated block distributions',
      'invert C1,C2 to recover stay and absolute directional bias for 000111',
      'D_L=0 for both achiral and alternating observations through L=8',
      'all 010101 word distributions are identical across tested biases through L=8',
    ],
    caveat: 'Identification of |p-q| requires the known six-site homogeneous ring, the fixed 000111 labeling, stationarity, and known noiseless emissions; correlation values alone do not identify model architecture or direction sign.',
  };
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const report = runModelKnowledgeCheck();
  const outPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../results/model-knowledge.json');
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({ status: report.status, output: outPath }) + '\n');
}
