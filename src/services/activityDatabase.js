import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { getDatabase } from './patientDatabase';
import { createActivityRepository } from './activityRepository';
import { checkActivitySnapshot } from './activityIntegrity';
export const activityDatabase = createActivityRepository(getDatabase);

const operations = new Map();
/** @template T @param {string} owner @param {() => Promise<T>} operation */
function serialize(owner, operation) {
  const result = (operations.get(owner) ?? Promise.resolve()).then(operation);
  const settled = result.catch(() => {});
  operations.set(owner, settled);
  return result.finally(() => {
    if (operations.get(owner) === settled) operations.delete(owner);
  });
}

/** @param {string} owner */
function checkpointKey(owner) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(owner)) throw new Error('Invalid activity owner');
  return `activity.checkpoint.v1.${owner}`;
}

/** @param {string} owner @param {boolean} [acceptCurrent] @returns {Promise<'unavailable'|'created'|'verified'|'changed'>} */
export function verifyActivity(owner, acceptCurrent = false) {
  return serialize(owner, async () => {
    if (!await SecureStore.isAvailableAsync()) return 'unavailable';
    const key = checkpointKey(owner);
    const db = await getDatabase();
    const previous = await SecureStore.getItemAsync(key);
    const rows = await db.getAllAsync('SELECT id,owner_id,event,category,target_id,occurred_at FROM activity_events WHERE owner_id = ? ORDER BY id', [owner]);
    const hash = (/** @type {string} */ value) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
    let result = await checkActivitySnapshot(rows, previous, hash);
    if (acceptCurrent && result.status === 'changed') result = await checkActivitySnapshot(rows, null, hash);
    if (result.checkpoint !== null) {
      await SecureStore.setItemAsync(key, result.checkpoint, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    }
    return result.status;
  });
}

/** @param {string} owner @param {() => Promise<void>} clear */
export function clearActivityWithAccount(owner, clear) {
  return serialize(owner, async () => {
    const key = checkpointKey(owner);
    const available = await SecureStore.isAvailableAsync().catch(() => false);
    await clear();
    // Clear the reference only after the user's requested database deletion commits.
    if (available) await SecureStore.deleteItemAsync(key).catch(() => console.warn('Activity checkpoint could not be cleared'));
  });
}
