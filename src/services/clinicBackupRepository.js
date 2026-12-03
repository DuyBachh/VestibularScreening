import { RETENTION_MS } from './patientTrashRepository.js';

const tables = {
  patients: ['id', 'code', 'name', 'birth_date', 'gender', 'notes', 'search_key', 'created_at', 'updated_at', 'deleted_at'],
  test_sessions: ['id', 'patient_id', 'test_id', 'started_at', 'ended_at', 'elapsed_ms', 'status', 'camera_status', 'deleted_segments', 'notes', 'device_model', 'eye_result', 'npc_result', 'pause_count'],
  report_branding: ['logo_data', 'updated_at'],
  battery_runs: ['id', 'patient_id', 'created_at', 'ended_at', 'camera_requested'],
  battery_items: ['battery_id', 'ordinal', 'test_id', 'session_id', 'phase', 'elapsed_ms', 'camera_error'],
};

/** @typedef {Record<string, string|number|null>} BackupRow */
/** @typedef {{version: 1, data: Record<string, BackupRow[]>}} ClinicSnapshot */

/** @param {unknown} payload @param {number} now @returns {ClinicSnapshot} */
export function readClinicSnapshot(payload, now = Date.now()) {
  const input = /** @type {ClinicSnapshot} */ (payload);
  if (input?.version !== 1 || !input.data || typeof input.data !== 'object') throw new Error('invalid_backup');
  const data = /** @type {Record<string, BackupRow[]>} */ ({});
  for (const [table, columns] of Object.entries(tables)) {
    const rows = input.data[table];
    if (!Array.isArray(rows) || rows.length > 12000) throw new Error('invalid_backup');
    data[table] = rows.map(row => {
      if (!row || typeof row !== 'object') throw new Error('invalid_backup');
      return Object.fromEntries(columns.map(column => {
        const value = table === 'test_sessions' && ['npc_result', 'pause_count'].includes(column) ? row[column] ?? null : row[column];
        if (column === 'pause_count' && value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) throw new Error('invalid_backup');
        if (value !== null && typeof value !== 'string' && !Number.isSafeInteger(value)) throw new Error('invalid_backup');
        return [column, value];
      }));
    });
  }
  const cutoff = now - RETENTION_MS;
  const expired = new Set(data.patients.filter(row => typeof row.deleted_at === 'number' && row.deleted_at <= cutoff).map(row => row.id));
  if (expired.size) {
    const removedSessions = new Set(data.test_sessions.filter(row => expired.has(row.patient_id)).map(row => row.id));
    const removedBatteries = new Set(data.battery_runs.filter(row => expired.has(row.patient_id)).map(row => row.id));
    data.patients = data.patients.filter(row => !expired.has(row.id));
    data.test_sessions = data.test_sessions.filter(row => !removedSessions.has(row.id));
    data.battery_runs = data.battery_runs.filter(row => !removedBatteries.has(row.id));
    data.battery_items = data.battery_items.filter(row => !removedBatteries.has(row.battery_id))
      .map(row => removedSessions.has(row.session_id) ? { ...row, session_id: null } : row);
  }
  return { version: 1, data };
}

/** @param {() => Promise<import('expo-sqlite').SQLiteDatabase>} getDatabase */
export function createClinicBackupRepository(getDatabase) {
  return {
    /** @param {string} owner @param {() => boolean} isCurrent @returns {Promise<ClinicSnapshot>} */
    async snapshot(owner, isCurrent) {
      const db = await getDatabase();
      const data = /** @type {Record<string, BackupRow[]>} */ ({});
      await db.withExclusiveTransactionAsync(async tx => {
        if (!isCurrent()) throw new Error('account_changed');
        for (const [table, columns] of Object.entries(tables)) {
          const fields = columns.map(column => table === 'battery_items' && column === 'session_id' ? 'CASE WHEN EXISTS (SELECT 1 FROM test_sessions s WHERE s.owner_id=battery_items.owner_id AND s.id=battery_items.session_id) THEN session_id ELSE NULL END AS session_id' : column);
          const rows = await tx.getAllAsync(`SELECT ${fields.join(', ')} FROM ${table} WHERE owner_id = ? ORDER BY rowid`, [owner]);
          data[table] = rows;
        }
        if (!isCurrent()) throw new Error('account_changed');
      });
      // Unfinished sequences are drafts and cannot be resumed from a snapshot.
      data.battery_runs = data.battery_runs.filter(row => !!row.ended_at);
      const ended = new Set(data.battery_runs.map(row => row.id));
      data.battery_items = data.battery_items.filter(row => ended.has(row.battery_id));
      return readClinicSnapshot({ version: 1, data });
    },
    /** @param {string} owner @param {unknown} payload @param {() => boolean} isCurrent */
    async restore(owner, payload, isCurrent) {
      const snapshot = readClinicSnapshot(payload);
      const db = await getDatabase();
      await db.withExclusiveTransactionAsync(async tx => {
        if (!isCurrent()) throw new Error('account_changed');
        const occupied = await tx.getFirstAsync(`SELECT 1 FROM patients WHERE owner_id=?
          UNION ALL SELECT 1 FROM test_sessions WHERE owner_id=?
          UNION ALL SELECT 1 FROM report_branding WHERE owner_id=?
          UNION ALL SELECT 1 FROM pending_runs WHERE owner_id=?
          UNION ALL SELECT 1 FROM battery_runs WHERE owner_id=? LIMIT 1`, [owner, owner, owner, owner, owner]);
        if (occupied) throw new Error('device_not_empty');
        for (const [table, columns] of Object.entries(tables)) {
          for (const row of snapshot.data[table]) {
            if (!isCurrent()) throw new Error('account_changed');
            await tx.runAsync(`INSERT INTO ${table}(owner_id,${columns.join(',')}) VALUES(${columns.map(() => '?').concat('?').join(',')})`,
            [owner, ...columns.map(column => row[column])]);
          }
        }
        if (!isCurrent()) throw new Error('account_changed');
        const violations = await tx.getAllAsync('PRAGMA foreign_key_check');
        if (violations.length) throw new Error('invalid_backup');
      });
    },
  };
}

