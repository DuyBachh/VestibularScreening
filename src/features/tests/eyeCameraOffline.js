import { File, Paths } from 'expo-file-system';
import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import manifest from './eyeOfflineManifest.json';

const { filename, size, sha256 } = manifest;

/** @returns {File|null} */
export function getOfflineCamera() {
  try {
    const file = new File(Paths.document, filename);
    return file.exists && file.size === size ? file : null;
  } catch {
    return null;
  }
}

/** @type {Promise<File | null> | undefined} */
let installing;

export function installEmbeddedOfflineCamera() {
  installing ??= writeEmbeddedOfflineCamera().finally(() => { installing = undefined; });
  return installing;
}

async function writeEmbeddedOfflineCamera() {
  const existing = getOfflineCamera();
  if (existing) return existing;
  const { embeddedEyeCamera } = require('./embeddedEyeCameraPayload');
  if (!embeddedEyeCamera) return null;

  const target = new File(Paths.document, filename);
  const temporary = new File(Paths.document, `${filename}.embedded-partial`);
  try {
    await temporary.write(embeddedEyeCamera);
    if (temporary.size !== size) throw new Error('Unexpected embedded camera size.');
    if (getOfflineCamera()) return target;
    if (target.exists) target.delete();
    await temporary.move(target);
    return target;
  } finally {
    // Moving a File updates its URI, so retain a separate reference for cleanup.
    const leftover = new File(Paths.document, `${filename}.embedded-partial`);
    if (leftover.exists) leftover.delete();
  }
}

/** @type {Promise<File> | undefined} */
let downloading;
/** @param {string} onlineUrl */
export function downloadOfflineCamera(onlineUrl) {
  if (downloading) return downloading;
  downloading = (async () => {
    const source = new URL(filename, onlineUrl);
    if (source.protocol !== 'https:') throw new Error('Expected a secure camera download.');
    const target = new File(Paths.document, filename);
    if (getOfflineCamera()) return target;
    const temporary = new File(Paths.document, `${filename}.partial`);
    try {
      const file = await File.downloadFileAsync(source.href, temporary, { idempotent: true });
      if (file.size !== size) throw new Error('Unexpected offline camera size.');
      const buffer = await digest(CryptoDigestAlgorithm.SHA256, await file.bytes());
      const actual = Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
      if (actual !== sha256) throw new Error('Offline camera integrity check failed.');
      if (getOfflineCamera()) return target;
      if (target.exists) target.delete();
      await file.move(target);
      return target;
    } finally {
      if (temporary.exists) temporary.delete();
    }
  })().finally(() => { downloading = undefined; });
  return downloading;
}
