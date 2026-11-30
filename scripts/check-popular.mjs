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
function scriptBody(html, id) {
  const startTag = '<script id="' + id + '">';
  const start = html.indexOf(startTag);
  if (start < 0) throw new Error('missing inline script ' + id);
  const bodyStart = start + startTag.length;
  const end = html.indexOf('</script>', bodyStart);
  if (end < 0) throw new Error('unterminated inline script ' + id);
  return html.slice(bodyStart, end);
}
function apiInVm(modelScript, document = undefined) {
  const sandbox = vm.createContext(document ? { console, document } : { console });
  vm.runInContext(modelScript, sandbox, { timeout: 5000, filename: 'popular-model-inline.js' });
  const api = sandbox.PopularModel ?? sandbox.PopularDemo;
  if (!api || typeof api.calculate !== 'function') throw new TypeError('inline script must expose PopularModel.calculate');
  return { api, sandbox };
}
function smokePopularUi(html) {
  const elements = new Map();
  for (const id of ['window','noise','window-value','noise-value','accuracy','divergence','p0010','p0100','window-note','pair-intro']) {
    elements.set(id, { id, value: id === 'window' ? '4' : id === 'noise' ? '0' : '', textContent: '', listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } });
  }
  const document = { getElementById: id => elements.get(id) ?? null };
  const modelScript = scriptBody(html, 'popular-model');
  const uiScript = scriptBody(html, 'popular-ui');
  const { api, sandbox } = apiInVm(modelScript, document);
  vm.runInContext(uiScript, sandbox, { timeout: 5000, filename: 'popular-ui-inline.js' });
  assert.equal(elements.get('accuracy').textContent, '58,6 %');
  assert.equal(typeof elements.get('window').listeners.input, 'function');
  assert.equal(typeof elements.get('noise').listeners.input, 'function');
  elements.get('window').value = '7';
  elements.get('noise').value = '20';
  elements.get('window').listeners.input();
  const expected = api.calculate({ length: 7, noise: 0.2 });
  const displayedAccuracy = Number(elements.get('accuracy').textContent.replace(' %','').replace(',','.'));
  close(displayedAccuracy, expected.accuracy * 100, 'DOM stub slider accuracy', 0.051);
  close(Number(elements.get('divergence').textContent.replace(',','.')), expected.rawD, 'DOM stub slider divergence', 0.000051);
  assert.equal(elements.get('noise-value').textContent, '20 %');
  return { mode: 'deterministic minimal DOM stub; not a browser render or visual inspection', initialAccuracyText: '58,6 %', inputListenersRegistered: true, updatedLength: 7, updatedNoise: 0.2, updatedAccuracyText: elements.get('accuracy').textContent, updatedDivergenceText: elements.get('divergence').textContent, outputMatchesCalculator: true };
}
function compareCalculation(api, model, length, noise) {
  const reference = wordDistribution(model, length);
  const actual = api.calculate({ length, noise });
  assert.ok(actual && Array.isArray(actual.distribution), 'calculate must return a distribution array');
  assert.equal(actual.distribution.length, reference.length);
  const map = new Map(actual.distribution.map(row => [row.word, row.probability]));
  assert.equal(map.size, reference.length, 'distribution words must be unique');
  let total = 0, maxError = 0;
  for (const row of reference) {
    const got = map.get(row.word);
    close(got, row.probability, 'P(' + row.word + ') at L=' + length + ', noise=' + noise);
    total += got;
    maxError = Math.max(maxError, Math.abs(got - row.probability));
  }
  close(total, 1, 'normalization');
  close(actual.rawD, divergence(reference), 'D_L at L=' + length + ', noise=' + noise);
  const l1 = reference.reduce((sum, row) => sum + Math.abs(row.probability - (map.get([...row.word].reverse().join('')) ?? 0)), 0);
  const accuracy = 0.5 + 0.25 * l1;
  close(actual.accuracy, accuracy, 'equal-prior Bayes accuracy');
  if (actual.pairs) {
    const four = new Map(wordDistribution(model, 4).map(row => [row.word, row.probability]));
    close(actual.pairs['0010'], four.get('0010') ?? 0, 'P(0010) four-block pair');
    close(actual.pairs['0100'], four.get('0100') ?? 0, 'P(0100) four-block pair');
  }
  return { length, noise, wordCount: reference.length, maxProbabilityError: maxError, rawD: actual.rawD, accuracy };
}
function auditSavedClaims({ geometry, certificates, tests, power, sensor, finalVerification }) {
  const totalScanned = geometry.scans.reduce((sum, row) => sum + row.totalCount, 0);
  const certRows = certificates.records ?? [];
  const power49 = power.powerApproximation.noiseSweep.find(row => row.noise === 0.49);
  const power40 = power.powerApproximation.noiseSweep.find(row => row.noise === 0.4);
  const ex = sensor.example;
  assert.equal(geometry.scope.totalNecklaces, '7161408');
  assert.equal(geometry.scope.totalNecklacesScannedAtNewStateCounts, 7003488);
  assert.equal(geometry.scope.priorExactArithmeticChecks.matchCount, 368);
  assert.equal(geometry.scope.priorExactArithmeticChecks.mismatchCount, 0);
  assert.equal(certificates.cases, 56);
  assert.equal(certificates.certified, 56);
  assert.equal(certRows.length, 56);
  assert.equal(tests.expectedCases, 29);
  assert.equal(tests.passed, 29);
  assert.equal(tests.failed, 0);
  assert.equal(finalVerification.achiralAllLengthCertificates, 56);
  assert.equal(ex.sourceWordsEnumerated, 64);
  assert.equal(ex.distribution.find(row => row.word === '0010').count, 5);
  assert.equal(ex.distribution.find(row => row.word === '0100').count, 6);
  close(ex.divergenceNatsAtLengthFour, Math.log(27 / 5) / 64, 'sensor D4');
  close(ex.bayesOrientationAverageAccuracy, 17 / 32, 'sensor Bayes');
  assert.equal(power40.approximate80PercentPowerWindows, 2069152);
  assert.equal(power49.approximate80PercentPowerWindows, 2054572579310);
  assert.match(power.powerApproximation.caveat, /not Monte Carlo/i);
  assert.match(power40.approximation, /normal approximation/i);
  return { balancedNecklacesSizes4to30: Number(geometry.scope.totalNecklaces), scannedAtSizes26to30: totalScanned, priorExactChecks: 368, allLengthAchiralCertificates: 56, testCasesPassed: 29, sensorSourceWords: 64, sensorCounts0010_0100: [5,6], powerNoise04Windows: power40.approximate80PercentPowerWindows, powerNoise049Windows: power49.approximate80PercentPowerWindows, powerValuesAreNormalApproximation: true };
}
function auditArticleClaims(html) {
  const text = html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const checks = [
    ['balanced necklace catalogue has stated finite scope', /7 161 408 vyvážených kruhových vzorů se 4 až 30 místy/.test(text) && /konečný katalog/.test(text)],
    ['short-word claim is scoped to stationary binary observation', /To platí pro stacionární binární pozorování obecně/.test(text)],
    ['58.6% is an equal-prior known-model one-block average', /znalosti modelu je nejlepší úspěšnost z jediného čtyřbitového úseku jen asi 58,6 %/.test(text)],
    ['sensor witness probabilities are 5/64 and 6/64', /P\(0010\)=5\/64 a P\(0100\)=6\/64/.test(text)],
    ['40% noise planning number is model-specific and a normal approximation', /2,07 milionu překrývajících se čtyřbitových oken/.test(text) && /normální aproximaci/.test(text)],
    ['empirical asymmetry is not stated as proof of irreversibility', /kladný empirický rozdíl sám nedokazuje nevratnost/.test(text)],
    ['no physical heat inference is made', /neodvozujeme produkci tepla/.test(text) && /sama neměří teplo ani energii/.test(text)],
  ];
  for (const [label, passed] of checks) assert.ok(passed, 'article claim review failed: ' + label);
  return checks.map(([claim, passed]) => ({ claim, passed }));
}
export async function checkPopularization({ articlePath = 'docs/index.html', write = false } = {}) {
  const html = await readFile(path.resolve(root, articlePath), 'utf8');
  const { api } = apiInVm(scriptBody(html, 'popular-model'));
  const uiSmoke = smokePopularUi(html);
  const comparisons = [];
  for (const noise of [0,0.1,0.5]) {
    const model = createRing({ labels: [0,0,1,0,1,1], p: 0.65, q: 0.25, stay: 0.1, noise });
    for (let length = 1; length <= 10; length += 1) comparisons.push(compareCalculation(api, model, length, noise));
  }
  for (const [length, noise] of [[2,0.25],[7,0.33],[10,0.49]]) {
    const model = createRing({ labels: [0,0,1,0,1,1], p: 0.65, q: 0.25, stay: 0.1, noise });
    comparisons.push(compareCalculation(api, model, length, noise));
  }
  close(comparisons.find(row => row.length === 4 && row.noise === 0).accuracy, 0.5863333333333333, 'default L4 Bayes accuracy');
  assert.ok(comparisons.filter(row => row.noise === 0 && row.length <= 3).every(row => Math.abs(row.accuracy - 0.5) < TOL));
  const [geometry, certificates, tests, power, sensor, finalVerification] = await Promise.all([
    readJson('results/geometry-scan.json'), readJson('results/catalogue-certificates.json'), readJson('results/test-suite.json'),
    readJson('results/power.json'), readJson('results/sensor.json'), readJson('results/final-verification.json'),
  ]);
  const savedClaimAudit = auditSavedClaims({ geometry, certificates, tests, power, sensor, finalVerification });
  const articleClaims = auditArticleClaims(html);
  const report = {
    status: 'passed',
    scope: 'Numerical and saved-claim audit plus deterministic DOM-stub smoke; no browser rendering or visual inspection.',
    article: articlePath,
    inlineScriptId: 'popular-model',
    comparedCases: comparisons.length,
    tolerance: TOL,
    maxProbabilityError: Math.max(...comparisons.map(row => row.maxProbabilityError)),
    comparisons,
    savedClaimAudit,
    articleClaims,
    uiSmoke,
    warnings: [
      '7,161,408 is a balanced-necklace geometry catalogue, not 7,161,408 complete temporal distributions.',
      'The 56 achiral cases have all-length certificates; do not describe other cases as exhaustively classified unless separately certified.',
      'The 2.05e12-window high-noise figure is a normal approximation, not observed Monte Carlo.',
      '58.633% is equal-prior known-model accuracy averaged over one block, not confidence in the direction of one observed word.',
      'The stationary binary no-go statement concerns consecutive words, not arbitrary nonstationary finite streams.',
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
