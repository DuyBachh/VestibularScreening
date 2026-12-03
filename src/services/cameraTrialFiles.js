import { Directory, File, Paths } from 'expo-file-system';

function manifest() { return new File(Paths.document, 'camera-trial-pending.json'); }

/** Delete only a camera result in this app's cache. @param {string} uri */
export function deleteTrialVideo(uri) {
  const file = new File(uri);
  if (!file.uri.startsWith(`${Paths.cache.uri.replace(/\/$/, '')}/`)) throw new Error('Invalid cache path');
  const pending = manifest();
  // Remember returned files so a failed deletion can be retried on the next visit.
  try { pending.writeSync(JSON.stringify(file.uri)); } catch { /* Still attempt deletion. */ }
  if (file.exists) file.delete();
  if (file.exists) throw new Error('Video still exists');
  if (pending.exists) pending.delete();
}

export function cleanPendingTrialVideo() {
  const pending = manifest();
  if (!pending.exists) return;
  const uri = JSON.parse(pending.textSync());
  if (typeof uri !== 'string') throw new Error('Invalid pending video');
  deleteTrialVideo(uri);
}

let startupCleanupRan = false;

/** Expo Camera writes UUID-named videos to Cache/Camera before returning their URI. */
export function cleanInterruptedCameraVideosOnLaunch() {
  if (startupCleanupRan) return;
  startupCleanupRan = true;
  const cache = new Directory(Paths.cache, 'Camera');
  if (cache.exists) {
    const videoName = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:mov|mp4)$/i;
    for (const entry of cache.list()) {
      if (!(entry instanceof File) || !videoName.test(entry.name)) continue;
      try { entry.delete(); } catch { /* Other leftovers can still be removed. */ }
    }
  }
  cleanPendingTrialVideo();
}
