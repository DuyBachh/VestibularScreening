import { isRunningInExpoGo } from 'expo';
import { getRandomBytesAsync } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

const legacyName = 'vestibular-screening.db';
const encryptedName = 'vestibular-screening-encrypted.db';
const keyName = 'vestibular.sqlite.key.v1';

/** @param {string} name */
function databaseFile(name) {
  const directory = SQLite.defaultDatabaseDirectory;
  return new File(directory.startsWith('file:') ? directory : `file://${directory.split('/').map(encodeURIComponent).join('/')}`, name);
}

/** @returns {Promise<string>} */
async function databaseKey() {
  const saved = await SecureStore.getItemAsync(keyName);
  if (saved && /^[a-f0-9]{64}$/.test(saved)) return saved;
  if (saved !== null || databaseFile(encryptedName).exists) {
    throw new Error('The database key is missing or invalid.');
  }
  const bytes = await getRandomBytesAsync(32);
  const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(keyName, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return key;
}

/** @param {string} key */
async function openKeyedConnection(key) {
  // SQLCipher needs the key before the first schema read on every connection.
  const database = await SQLite.openDatabaseAsync(encryptedName, { useNewConnection: true });
  try {
    const cipher = await database.getFirstAsync('PRAGMA cipher_version;');
    if (!cipher) throw new Error('This build does not include SQLCipher.');
    await database.execAsync(`PRAGMA key = "x'${key}'";`);
    await database.getFirstAsync('SELECT count(*) FROM sqlite_schema;');
    await database.execAsync('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    return database;
  } catch (failure) {
    await database.closeAsync().catch(() => {});
    throw failure;
  }
}

/** @returns {Promise<SQLite.SQLiteDatabase>} */
export async function openLocalDatabase() {
  if (Platform.OS === 'web' || isRunningInExpoGo()) return SQLite.openDatabaseAsync(legacyName);
  if (databaseFile(legacyName).exists && !databaseFile(encryptedName).exists) {
    throw new Error('A legacy database needs to be transferred before enabling encryption.');
  }
  const key = await databaseKey();
  const database = await openKeyedConnection(key);
  // Expo's default exclusive transaction opens an unkeyed connection and begins immediately.
  database.withExclusiveTransactionAsync = async task => {
    const transaction = await openKeyedConnection(key);
    try {
      await transaction.execAsync('BEGIN IMMEDIATE;');
      await task(transaction);
      await transaction.execAsync('COMMIT;');
    } catch (failure) {
      await transaction.execAsync('ROLLBACK;').catch(() => {});
      throw failure;
    } finally {
      await transaction.closeAsync();
    }
  };
  return database;
}
