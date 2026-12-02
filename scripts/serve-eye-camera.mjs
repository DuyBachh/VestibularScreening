import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/camera.css', ['camera.css', 'text/css; charset=utf-8']],
  ['/camera.mjs', ['camera.mjs', 'text/javascript; charset=utf-8']],
  ['/quality.mjs', ['quality.mjs', 'text/javascript; charset=utf-8']],
  ['/calibration.mjs', ['calibration.mjs', 'text/javascript; charset=utf-8']],
  ['/latency.mjs', ['latency.mjs', 'text/javascript; charset=utf-8']],
  ['/protocol.mjs', ['protocol.mjs', 'text/javascript; charset=utf-8']],
  ['/metrics.mjs', ['metrics.mjs', 'text/javascript; charset=utf-8']],
]);
const responses = new Map(await Promise.all([...files].map(async ([path, [name, type]]) => [
  path, { type, body: await readFile(new URL(`../web/eye-camera/${name}`, import.meta.url)) },
])));
const port = Number(process.argv[2] ?? 8765);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a port between 1024 and 65535.');

createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const asset = responses.get(request.url?.split('?')[0]);
  if (!asset) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': asset.type,
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(self), microphone=()',
    'Cache-Control': 'no-store',
  }).end(request.method === 'HEAD' ? undefined : asset.body);
}).listen(port, '127.0.0.1', () => console.log(`Eye camera test: http://127.0.0.1:${port}`));
