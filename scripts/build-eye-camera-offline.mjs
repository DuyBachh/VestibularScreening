import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const camera = join(project, 'web', 'eye-camera');
const output = process.argv[2];
if (!output) throw new Error('Pass the output HTML path.');
const runtime = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const model = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const urls = [
  `${runtime}/vision_bundle.mjs`,
  `${runtime}/wasm/vision_wasm_nosimd_internal.js`,
  `${runtime}/wasm/vision_wasm_nosimd_internal.wasm`,
  model,
];
const dir = await mkdtemp(join(tmpdir(), 'eye-camera-'));
try {
  const [vision, loader, wasm, weights] = await Promise.all(urls.map(async url => {
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`Asset download returned ${response.status}: ${url}`);
    return Buffer.from(await response.arrayBuffer());
  }));
  if (wasm.readUInt32BE(0) !== 0x0061736d || weights.subarray(2, 4).toString() !== 'PK') {
    throw new Error('Unexpected model or WASM format');
  }
  await writeFile(join(dir, 'vision.mjs'), vision);
  const entry = join(dir, 'entry.mjs');
  const bundled = join(dir, 'bundle.js');
  await writeFile(entry, `import * as vision from './vision.mjs';
    const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
    const asset = (value, type) => URL.createObjectURL(new Blob([decode(value)], { type }));
    let files;
    globalThis.offlineEyeAssets = {
      vision,
      files: () => files ??= {
        wasmLoaderPath: asset(${JSON.stringify(loader.toString('base64'))}, 'text/javascript'),
        wasmBinaryPath: asset(${JSON.stringify(wasm.toString('base64'))}, 'application/wasm'),
      },
      model: () => decode(${JSON.stringify(weights.toString('base64'))}),
    };
    import(${JSON.stringify(join(camera, 'camera.mjs').replaceAll('\\', '/'))});
  `);
  // The entry and output are passed as separate arguments to Node's npm CLI.
  const npmCli = process.env.npm_execpath;
  if (!npmCli) throw new Error('Run this script through npm run build:eye-offline.');
  const build = spawnSync(process.execPath, [npmCli, 'exec', '--yes', '--package=esbuild@0.25.12', '--',
    'esbuild', entry, '--bundle', '--minify', '--format=iife', '--target=safari16', `--outfile=${bundled}`],
  { stdio: 'inherit' });
  if (build.status !== 0) throw new Error('Could not bundle the offline camera.');
  const [html, css, js] = await Promise.all([
    readFile(join(camera, 'index.html'), 'utf8'),
    readFile(join(camera, 'camera.css'), 'utf8'),
    readFile(bundled, 'utf8'),
  ]);
  const page = html
    .replace(/content="default-src [^"]+"/, "content=\"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; connect-src blob:; style-src 'unsafe-inline'; media-src blob:; base-uri 'none'; form-action 'none'\"")
    .replace(/<link rel="stylesheet"[^>]+>/, () => `<style>${css}</style>`)
    .replace(/<script type="module"[^>]+><\/script>/, () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
  await writeFile(resolve(output), page);
} finally {
  if (dirname(resolve(dir)) === resolve(tmpdir()) && basename(dir).startsWith('eye-camera-')) {
    await rm(dir, { recursive: true, force: true });
  }
}
