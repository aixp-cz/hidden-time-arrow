import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

export async function startServer({ port = 4173, unref = true } = {}) {
  const server = createServer(async (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
    catch { res.writeHead(400).end('Bad request'); return; }

    if (pathname === '/') pathname = '/index.html';
    const target = path.resolve(root, '.' + pathname);
    if (!target.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
    try {
      if (!(await stat(target)).isFile()) { res.writeHead(404).end('Not found'); return; }
      const body = await readFile(target);
      res.writeHead(200, { 'content-type': types[path.extname(target)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' });
      res.end(body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  if (unref) server.unref();
  return server;
}

if (typeof process !== 'undefined' && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    const argumentPort = args[0] === '--port' ? args[1] : args[0];
    const requestedPort = argumentPort || process.env.PORT || '4173';
    const port = Number(requestedPort);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new RangeError('port must be an integer from 0 to 65535');
    const server = await startServer({ port, unref: false });
    console.log('Serving docs at http://127.0.0.1:' + server.address().port);
  } catch (error) {
    console.error('Could not start local docs server:', error.message);
    process.exitCode = 1;
  }
}
