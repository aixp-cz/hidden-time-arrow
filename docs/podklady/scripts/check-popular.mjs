import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRing, wordDistribution, divergence } from '../lab/core.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOL = 2e-13;

function close(actual, expected, label, tolerance = TOL) {
  assert.ok(Number.isFinite(actual), label + ': expected finite number, got ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance, label + ': ' + actual + ' != ' + expected);
}

function readJson(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8').then(JSON.parse);
}

function extractModelScript(html) {
  const match = html.match(/<script\b(?=[^>]*\bid=["']popular-model["'])[^>]*>([\s\S]*?)<\/script\s*>/i);
  if (!match) throw new Error('docs/index.html has no inline <script id="popular-model">');
  return match[1];
}

function runInIsolatedVm(script) {
  const sandbox = vm.createContext({ console });
  vm.runInContext(script, sandbox, { timeout: 5000, filename: 'popular-model-inline.js' });
  const api = sandbox.PopularModel ?? sandbox.PopularDemo;
  if (!api || typeof api.calculate !== 'function') {
    throw new TypeError('inline script must expose PopularModel.calculate or PopularDemo.calculate on globalThis');
  }
  return api;
}

function articleResult(api, length, noise) {
  const result = api.calculate({ length, noise });
  if (!result || !Array.isArray(result.distribution)) throw new TypeError('calculate must return a distribution array');
  return result;
}

function compareCalculation(api, model, length, noise) {
  const reference = wordDistribution(model, length);
  const actual = articleResult(api, length, noise);
  assert.equal(actual.distribution.length, reference.length, 'word count at L=' + length + ', noise=' + noise);
  const actualByWord = new Map(actual.distribution.map(row => [row.word, row.probability]));
  assert.equal(actualByWord.size, reference.length, 'distribution must have unique word keys');
  let normalization = 0;
  for (const row of reference) {
    const got = actualByWord.get(row.word);
    close(got, row.probability, 'P(' + row.word + ') at L=' + length + ', noise=' + noise);
    normalization += got;
  }
  close(normalization, 1, 'normalization at L=' + length + ', noise=' + noise);
  const expectedD = divergence(reference);
  close(actual.rawD, expectedD, 'D_L at L=' + length + ', noise=' + noise);
  const sumAbs = reference.reduce((sum, row) => {
    const rev = [...row.word].reverse().join('');
    return sum + Math.abs(row.probability - (actualByWord.get(rev) ?? 0));
  }, 0);
  const expectedAccuracy = 0.5 + 0.25 * sumAbs;
  close(actual.accuracy, expectedAccuracy, 'equal-prior Bayes accuracy at L=' + length + ', noise=' + noise);
  if (actual.pairs) {
    close(actual.pairs['0010'], actualByWord.get('0010') ?? 0, 'P(0010) pair field');
    close(actual.pairs['0100'], actualByWord.get('0100') ?? 0, 'P(0100) pair field');
  }
  return { length, noise, wordCount: reference.length, maxProbabilityError: Math.max(...reference.map(row => Math.abs(actualByWord.get(row.word) - row.probability))), rawD: expectedD, accuracy: expectedAccuracy };
}

function auditSavedClaims({ geometry, certificates, tests, power, sensor, finalVerification }) {
  const totalScanned = geometry.scans.reduce((sum, row) => sum + row.totalCount, 0);
  const count26to30 = geometry.scope.totalNecklacesAtNewStateCounts ?? String(totalScanned);
  const certificateRows = certificates.records ?? [];
  const certifiedAll = certificates.certified ?? [];
  const achiralCertificateCount = Array.isArray(certifiedAll) ? certifiedAll.length : (Number.isFinite(certifiedAll) ? certifiedAll : certificateRows.filter(row => row.status === 'certified').length);
  const sensorExample = sensor.example;
  const power49 = power.powerApproximation.noiseSweep.find(row => row.noise === 0.49);
  assert.equal(geometry.scope.totalNecklaces, '7161408');
  assert.equal(geometry.scope.totalNecklacesScannedAtNewStateCounts, 7003488);
  assert.equal(geometry.scope.priorExactArithmeticChecks.matchCount, 368);
  assert.equal(geometry.scope.priorExactArithmeticChecks.mismatchCount, 0);
  assert.equal(geometry.scope.priorExactArithmeticChecks.onsetHistogram['none-through-exact-maxLength'], 56);
  assert.equal(tests.status, 'passed');
  assert.equal(tests.expectedCases, 29);
  assert.equal(tests.passed, 29);
  assert.equal(tests.failed, 0);
  assert.equal(finalVerification.achiralAllLengthCertificates, 56);
  assert.equal(certificates.cases, 56);
  assert.equal(certificates.certified, 56);
  assert.equal(certificateRows.length, 56);
  assert.equal(sensorExample.sourceWordsEnumerated, 64);
  assert.equal(sensorExample.distribution.find(row => row.word === '0010').count, 5);
  assert.equal(sensorExample.distribution.find(row => row.word === '0100').count, 6);
  close(sensorExample.divergenceNatsAtLengthFour, Math.log(27 / 5) / 64, 'sensor D4');
  close(sensorExample.bayesOrientationAverageAccuracy, 17 / 32, 'sensor Bayes accuracy');
  assert.equal(power49.approximate80PercentPowerWindows, 2054572579310);
  assert.match(power.powerApproximation.caveat, /not Monte Carlo/i);
  assert.match(power49.approximation, /normal approximation/i);
  return {
    balancedNecklacesAllSizes4to30: Number(geometry.scope.totalNecklaces),
    newlyScannedAtSizes26to30: totalScanned,
    priorExactChecks: geometry.scope.priorExactArithmeticChecks.matchCount,
    allLengthAchiralCertificates: finalVerification.achiralAllLengthCertificates,
    testCasesPassed: tests.passed,
    sensorSourceWords: sensorExample.sourceWordsEnumerated,
    sensorWordCounts: { '0010': 5, '0100': 6 },
    powerNoise049Windows: power49.approximate80PercentPowerWindows,
    powerValueIsNormalApproximation: true,
    certificateRecordCount: certificateRows.length,
    certificateStatusCount: achiralCertificateCount,
    scopeStringForNewCounts: count26to30,
  };
}

export async function checkPopularization({ articlePath = 'docs/index.html', write = false } = {}) {
  const html = await readFile(path.resolve(root, articlePath), 'utf8');
  const script = extractModelScript(html);
  const api = runInIsolatedVm(script);
  const comparisons = [];
  for (const noise of [0, 0.1, 0.5]) {
    const model = createRing({ labels: [0,0,1,0,1,1], p: 0.65, q: 0.25, stay: 0.1, noise });
    for (let length = 1; length <= 10; length += 1) comparisons.push(compareCalculation(api, model, length, noise));
  }
  // Probe off-grid values too, so a table of the headline cases does not pass.
  for (const [length, noise] of [[2,0.25],[7,0.33],[10,0.49]]) {
    const model = createRing({ labels: [0,0,1,0,1,1], p: 0.65, q: 0.25, stay: 0.1, noise });
    comparisons.push(compareCalculation(api, model, length, noise));
  }
  close(comparisons.find(row => row.length === 4 && row.noise === 0).accuracy, 0.5863333333333333, 'headline L4 accuracy');
  assert.ok(comparisons.filter(row => row.noise === 0 && row.length <= 3).every(row => Math.abs(row.accuracy - 0.5) < TOL));

  const [geometry, certificates, tests, power, sensor, finalVerification] = await Promise.all([
    readJson('results/geometry-scan.json'),
    readJson('results/catalogue-certificates.json'),
    readJson('results/test-suite.json'),
    readJson('results/power.json'),
    readJson('results/sensor.json'),
    readJson('results/final-verification.json'),
  ]);
  const savedClaimAudit = auditSavedClaims({ geometry, certificates, tests, power, sensor, finalVerification });
  const report = {
    status: 'passed',
    scope: 'Numerical and saved-claim audit only; no browser rendering or visual inspection.',
    article: articlePath,
    inlineScriptId: 'popular-model',
    comparedCases: comparisons.length,
    tolerance: TOL,
    comparisons,
    savedClaimAudit,
    warnings: [
      'The 7,161,408 count is a balanced-necklace geometry catalogue, not 7,161,408 complete temporal distributions.',
      'The 56 achiral cases have all-length certificates; do not describe other cases as exhaustively classified unless separately certified.',
      'The 2.05e12-window high-noise sample requirement is a normal approximation, not observed Monte Carlo.',
      'The 58.633% default accuracy is an equal-prior, known-model average for one block, not a posterior/confidence for a particular observed word.',
      'Stationary binary no-go statements concern consecutive words and do not apply to arbitrary nonstationary finite streams.',
      'No physical heat or thermodynamic entropy claim follows without a physical realization.',
    ],
  };
  if (write) {
    await mkdir(path.dirname(path.resolve(root, 'results/popularization-check.json')), { recursive: true });
    await writeFile(path.resolve(root, 'results/popularization-check.json'), JSON.stringify(report, null, 2) + '\n');
  }
  return report;
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const articlePath = process.argv[2] || 'docs/index.html';
  const result = await checkPopularization({ articlePath, write: true });
  process.stdout.write(JSON.stringify({ status: result.status, comparedCases: result.comparedCases, output: 'results/popularization-check.json' }) + '\n');
}
