import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectAllThreeBitRules } from '../lab/sensor.mjs';

export async function writeSensorResults({ maxLength = 7 } = {}) {
  const data = inspectAllThreeBitRules(maxLength);
  await mkdir(resolve('results'), { recursive: true });
  await writeFile(resolve('results/sensor.json'), `${JSON.stringify(data, null, 2)}\n`);
  return { path: 'results/sensor.json', summary: data.allRuleSummary };
}

const runtimeProcess = globalThis.process;
const invoked = runtimeProcess?.argv?.[1] && import.meta.url === pathToFileURL(resolve(runtimeProcess.argv[1])).href;
if (invoked) {
  try {
    const result = await writeSensorResults();
    runtimeProcess.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    runtimeProcess.stderr.write(`${error.message}\n`);
    runtimeProcess.exitCode = 1;
  }
}
