import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'lab', 'core.mjs'), 'utf8');
const bundle = source.replace(/^export /gm, '') + '\n;globalThis.TimeArrow = Object.freeze({ createRing, wordDistribution, divergence, blockProfile, hiddenEntropyRate, simulate });\n';
await writeFile(path.join(root, 'docs', 'core.js'), bundle);
console.log('Updated docs/core.js from lab/core.mjs');
