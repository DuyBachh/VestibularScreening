import { fitsRunDuration, isSupportedDuration, LEGACY_DURATION_MS, MAX_TEST_DURATION_MS } from './testDuration.js';
import { t } from '../language/language.js';
import { isSupportedTest } from './catalog.js';
import { readEyeResult } from './eyeResult.js';
import { readNpcResult } from './npcResult.js';

export const SESSION_SCHEMA = `
  CREATE UNIQUE INDEX IF NOT EXISTS patients_owner_id ON patients(owner_id, id);
  CREATE TABLE IF NOT EXISTS test_sessions (
    id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL, patient_id TEXT,
    test_id TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT NOT NULL,
    elapsed_ms INTEGER NOT NULL CHECK(elapsed_ms BETWEEN 0 AND ${MAX_TEST_DURATION_MS}),
    status TEXT NOT NULL CHECK(status IN ('completed', 'cancelled')),
    camera_status TEXT NOT NULL CHECK(camera_status IN ('not_used', 'deleted', 'error')),
    deleted_segments INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', device_model TEXT NOT NULL DEFAULT '', eye_result TEXT, npc_result TEXT,
    pause_count INTEGER CHECK(pause_count >= 0),
    FOREIGN KEY(owner_id, patient_id) REFERENCES patients(owner_id, id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS sessions_owner_date ON test_sessions(owner_id, ended_at DESC);
  CREATE INDEX IF NOT EXISTS sessions_patient_date ON test_sessions(owner_id, patient_id, ended_at DESC);
`;

/** @typedef {{ id: string, patientId: string | null, testId: string, startedAt: string, endedAt: string,
 * elapsedMs: number, plannedMs?: number, deviceModel?: string, status: string, cameraStatus: string, deletedSegments: number, pauseCount?: number,
 * eyeResult?: import('./eyeResult').EyeResult, npcResult?: import('./npcResult').NpcResult }} SessionDraft */
/** @param {SessionDraft} draft @param {string} notes */
export function validateSession(draft, notes) {
  const npc = draft.testId === 'npc';
  const video = draft.testId === 'video-review';
  if (draft.pauseCount !== undefined && (!Number.isSafeInteger(draft.pauseCount) || draft.pauseCount < 0 || npc || video)) throw new Error(t("Phiên không hợp lệ."));
  if (!draft.id || (!npc && !video && !isSupportedTest(draft.testId))) throw new Error(t("Phiên không hợp lệ."));
  if (npc ? (!readNpcResult(draft.npcResult) || draft.eyeResult || draft.cameraStatus !== 'not_used' || draft.status !== 'completed') : draft.npcResult !== undefined) {
    throw new Error(t("Phiên không hợp lệ."));
  }
  if (!['completed', 'cancelled'].includes(draft.status)) throw new Error(t("Phiên chưa kết thúc."));
  const plannedMs = draft.plannedMs ?? LEGACY_DURATION_MS;
  if (video) {
    if (!Number.isInteger(draft.elapsedMs) || draft.elapsedMs < 1000 || draft.elapsedMs > MAX_TEST_DURATION_MS) throw new Error(t("Thời lượng không hợp lệ."));
    if (draft.cameraStatus !== 'not_used' || !draft.eyeResult?.valid || draft.eyeResult.cues !== 0 ||
        draft.eyeResult.trace?.some(([bin]) => bin * 500 >= draft.elapsedMs) ||
        Object.keys(draft.eyeResult.metrics ?? {}).some(key => key !== 'videoXSpeed' && key !== 'videoYSpeed')) {
      throw new Error(t('Kết quả đo mắt không hợp lệ.'));
    }
  } else if (npc ? draft.elapsedMs !== 0 : (!isSupportedDuration(draft.testId, plannedMs) || !fitsRunDuration(draft.elapsedMs, draft.status, plannedMs))) throw new Error(t("Thời lượng không hợp lệ."));
  const start = Date.parse(draft.startedAt), end = Date.parse(draft.endedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || (!video && end - start + 1000 < draft.elapsedMs)) throw new Error(t("Thời gian phiên không hợp lệ."));
  if (!['not_used', 'deleted', 'error'].includes(draft.cameraStatus) || !Number.isInteger(draft.deletedSegments) || draft.deletedSegments < 0) throw new Error(t("Trạng thái camera không hợp lệ."));
  if (draft.cameraStatus === 'not_used' && draft.deletedSegments !== 0) throw new Error(t("Dữ liệu camera không nhất quán."));
  if (draft.cameraStatus === 'deleted' && draft.elapsedMs > 0 && draft.deletedSegments === 0) throw new Error(t("Chưa xác nhận xóa video."));
  if (typeof notes !== 'string' || notes.trim().length > 1000) throw new Error(t("Ghi chú tối đa 1.000 ký tự."));
  if (draft.eyeResult && (draft.status !== 'completed' || !readEyeResult(draft.eyeResult))) throw new Error(t('Kết quả đo mắt không hợp lệ.'));
}

export function makeSessionId() { return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`; }
