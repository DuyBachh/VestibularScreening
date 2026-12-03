import { t } from '../features/language/language.js';

export const ACTIVITY_TABLE_SCHEMA = `CREATE TABLE IF NOT EXISTS activity_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id TEXT NOT NULL,
  event TEXT NOT NULL CHECK(event IN ('signed_in','signed_out','patient_created','patient_updated','patient_trashed','patient_restored','patient_deleted','run_started','run_cancelled','session_saved','session_notes_updated','pdf_preview_requested','pdf_created','pdf_share_requested')),
  category TEXT NOT NULL CHECK(category IN ('account','patient','session','report')),
  target_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_owner_id ON activity_events(owner_id, id DESC);
CREATE TABLE IF NOT EXISTS activity_clear_permits (owner_id TEXT PRIMARY KEY NOT NULL);`;

// Triggers share the mutation's SQLite statement: a failed write cannot leave a success log.
// No names, notes, birth dates, credentials, URIs or report contents are copied.
const stamp = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
export const ACTIVITY_SCHEMA = `${ACTIVITY_TABLE_SCHEMA}
CREATE TRIGGER IF NOT EXISTS activity_patient_create AFTER INSERT ON patients
WHEN NEW.id NOT GLOB 'clinic:*' BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'patient_created','patient',NEW.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_patient_update AFTER UPDATE ON patients
WHEN NEW.id NOT GLOB 'clinic:*' AND OLD.deleted_at IS NEW.deleted_at AND (OLD.code IS NOT NEW.code OR OLD.name IS NOT NEW.name OR OLD.birth_date IS NOT NEW.birth_date OR OLD.gender IS NOT NEW.gender OR OLD.notes IS NOT NEW.notes) BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'patient_updated','patient',NEW.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_patient_trash AFTER UPDATE ON patients WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'patient_trashed','patient',NEW.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_patient_restore AFTER UPDATE ON patients WHEN OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'patient_restored','patient',NEW.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_patient_delete AFTER DELETE ON patients BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(OLD.owner_id,'patient_deleted','patient',OLD.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_session_save AFTER INSERT ON test_sessions BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'session_saved','session',NEW.id,${stamp});
END;
CREATE TRIGGER IF NOT EXISTS activity_session_notes AFTER UPDATE OF notes ON test_sessions WHEN OLD.notes IS NOT NEW.notes BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(NEW.owner_id,'session_notes_updated','session',NEW.id,${stamp});
END;`;

export const RUN_ACTIVITY_TRIGGERS = `CREATE TRIGGER IF NOT EXISTS activity_run_start AFTER INSERT ON pending_runs BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
  VALUES(NEW.owner_id,'run_started','session',NEW.id,NEW.started_at);
END;
CREATE TRIGGER IF NOT EXISTS activity_run_cancel AFTER UPDATE OF status ON pending_runs
WHEN OLD.status='active' AND NEW.status='cancelled' BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
  VALUES(NEW.owner_id,'run_cancelled','session',NEW.id,NEW.ended_at);
END;`;

// SQLite requires rebuilding the table to extend the event CHECK constraint.
export const RUN_ACTIVITY_MIGRATION = `
CREATE TEMP TABLE prior_events AS SELECT * FROM activity_events;
DROP TABLE activity_events;
${ACTIVITY_SCHEMA}
INSERT INTO activity_events(id,owner_id,event,category,target_id,occurred_at)
  SELECT id,owner_id,event,category,target_id,occurred_at FROM prior_events;
DROP TABLE prior_events;
${RUN_ACTIVITY_TRIGGERS}`;

export const ACTIVITY_WRITE_GUARDS = `
CREATE TABLE IF NOT EXISTS activity_clear_permits (owner_id TEXT PRIMARY KEY NOT NULL);
CREATE TRIGGER IF NOT EXISTS activity_prevent_edit BEFORE UPDATE ON activity_events BEGIN
  SELECT RAISE(ABORT, 'Activity records are append-only');
END;
CREATE TRIGGER IF NOT EXISTS activity_prevent_replace BEFORE INSERT ON activity_events
WHEN EXISTS (SELECT 1 FROM activity_events WHERE id = NEW.id) BEGIN
  SELECT RAISE(ABORT, 'Activity records are append-only');
END;
CREATE TRIGGER IF NOT EXISTS activity_prevent_delete BEFORE DELETE ON activity_events
WHEN NOT EXISTS (SELECT 1 FROM activity_clear_permits WHERE owner_id = OLD.owner_id) BEGIN
  SELECT RAISE(ABORT, 'Activity records can only be cleared with account data');
END;
DROP TRIGGER IF EXISTS activity_session_save;
CREATE TRIGGER activity_session_save AFTER INSERT ON test_sessions BEGIN
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
    SELECT NEW.owner_id,'run_started','session',NEW.id,NEW.started_at
    WHERE NEW.eye_result IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM activity_events WHERE owner_id=NEW.owner_id AND event='run_started' AND target_id=NEW.id
    );
  INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
    VALUES(NEW.owner_id,'session_saved','session',NEW.id,${stamp});
END;`;

/** @typedef {{id: number, owner_id: string, event: string, category: string, target_id: string, occurred_at: string}} ActivityEvent */
/** @param {string} owner */
function requireOwner(owner) {
  if (typeof owner !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(owner)) throw new Error(t('Cần đăng nhập để xem nhật ký.'));
  return owner;
}
const REPORT_EVENTS = ['pdf_preview_requested', 'pdf_created', 'pdf_share_requested'];
/** @param {() => Promise<import('expo-sqlite').SQLiteDatabase>} getDatabase @param {() => Date} now */
export function createActivityRepository(getDatabase, now = () => new Date()) {
  return {
    /** @param {string} owner @param {{category?: string, beforeId?: number, limit?: number}} options @returns {Promise<ActivityEvent[]>} */
    async list(owner, { category = 'all', beforeId, limit = 30 } = {}) {
      requireOwner(owner);
      if (!['all', 'account', 'patient', 'session', 'report'].includes(category) || (beforeId !== undefined && (!Number.isSafeInteger(beforeId) || beforeId <= 0))) throw new Error(t('Bộ lọc nhật ký không hợp lệ.'));
      const size = Number.isFinite(limit) ? Math.min(100, Math.max(1, Math.floor(limit))) : 30;
      const db = await getDatabase();
      return db.getAllAsync(`SELECT id,owner_id,event,category,target_id,occurred_at FROM activity_events WHERE owner_id = ?
        ${category === 'all' ? '' : 'AND category = ?'} ${beforeId === undefined ? '' : 'AND id < ?'} ORDER BY id DESC LIMIT ?`,
      [owner, ...(category === 'all' ? [] : [category]), ...(beforeId === undefined ? [] : [beforeId]), size]);
    },
    /** @param {string} owner @param {'signed_in'|'signed_out'} event */
    async appendAccount(owner, event) {
      requireOwner(owner);
      const db = await getDatabase();
      await db.runAsync("INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES(?,?,'account','',?)", [owner,event,now().toISOString()]);
    },
    /** @param {string} owner @param {'run_started'|'run_cancelled'} event @param {{id: string, startedAt: string}} run @param {() => boolean} isCurrent */
    async appendCameraRun(owner, event, run, isCurrent) {
      requireOwner(owner);
      if (!/^s_[A-Za-z0-9_]{1,125}$/.test(run.id) || !['run_started', 'run_cancelled'].includes(event)) throw new Error(t('Thông tin nhật ký không hợp lệ.'));
      if (!isCurrent()) return;
      const db = await getDatabase();
      await db.withExclusiveTransactionAsync(async tx => {
        if (!isCurrent()) return;
        await tx.runAsync(`INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
          SELECT ?, 'run_started', 'session', ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM activity_events WHERE owner_id=? AND target_id=? AND event='run_started')`,
        [owner, run.id, run.startedAt, owner, run.id]);
        if (event === 'run_cancelled') await tx.runAsync(`INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
          SELECT ?, 'run_cancelled', 'session', ?, ? WHERE NOT EXISTS (
            SELECT 1 FROM activity_events WHERE owner_id=? AND target_id=? AND event IN ('run_cancelled','session_saved')
          )`, [owner, run.id, now().toISOString(), owner, run.id]);
      });
    },
    /** Native report events describe requests or verified file creation, never delivery.
     * @param {string} owner @param {string} event @param {string} targetId @param {"session"|"battery"} kind */
    async appendReport(owner, event, targetId, kind = 'session') {
      requireOwner(owner);
      if (!REPORT_EVENTS.includes(event) || typeof targetId !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(targetId)) throw new Error(t('Thông tin nhật ký không hợp lệ.'));
      const db = await getDatabase();
      // Both report types may be unlinked. The slash namespace cannot collide with a session ID.
      const table = kind === 'battery' ? 'battery_runs' : 'test_sessions';
      const logId = kind === 'battery' ? 'battery/' + targetId : targetId;
      const result = await db.runAsync(`INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at)
        SELECT ?,?,'report',?,? WHERE EXISTS (SELECT 1 FROM ${table} s LEFT JOIN patients p ON p.id=s.patient_id AND p.owner_id=s.owner_id
        WHERE s.id=? AND s.owner_id=? AND (s.patient_id IS NULL OR (p.id IS NOT NULL AND p.deleted_at IS NULL)))`,
      [owner, event, logId, now().toISOString(), targetId, owner]);
      if (!result.changes) throw new Error(t('Phiên không còn khả dụng để ghi nhật ký.'));
    },
  };
}
