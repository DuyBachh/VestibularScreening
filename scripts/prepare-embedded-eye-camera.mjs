import { createHash } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';

if (process.env.EAS_BUILD_PLATFORM === 'ios' && process.env.EAS_BUILD_PROFILE === 'preview' ||
    process.argv.includes('--local')) {
  const source = new URL('../src/features/tests/eyeOfflineManifest.json', import.meta.url);
  const { filename, size, sha256, baseUrl } = JSON.parse(await readFile(source, 'utf8'));
  const response = await fetch(new URL(filename, baseUrl), { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`Offline camera download failed (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== size || createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error('Offline camera package failed integrity verification.');
  }
  const output = new URL('../src/features/tests/embeddedEyeCameraPayload.js', import.meta.url);
  const temporary = new URL(output.href + '.partial');
  try {
    const html = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    await writeFile(temporary, `export const embeddedEyeCamera = ${JSON.stringify(html)};\n`);
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`Verified and embedded ${filename} (${size} bytes).`);
}
