import { SESSION_SCHEMA } from '../features/tests/sessionData.js';
import { ACTIVITY_SCHEMA, RUN_ACTIVITY_TRIGGERS } from './activityRepository.js';
import { BATTERY_SCHEMA } from './batteryRepository.js';
import { PENDING_RUN_SCHEMA } from './pendingRunRepository.js';

// Rebuild the three tables with duration constraints. Copy rows before
// restoring triggers so migration neither logs activity nor changes drafts.
const priorDraftColumns = 'id,owner_id,patient_id,test_id,started_at,ended_at,updated_at,elapsed_ms,status,camera_status,deleted_segments,notes,revision';
const priorSessionColumns = 'id,owner_id,patient_id,test_id,started_at,ended_at,elapsed_ms,status,camera_status,deleted_segments,notes';
export const TEST_DURATION_MIGRATION = `
CREATE TEMP TABLE prior_sessions AS SELECT * FROM test_sessions;
CREATE TEMP TABLE prior_drafts AS SELECT ${priorDraftColumns} FROM pending_runs;
CREATE TEMP TABLE prior_items AS SELECT * FROM battery_items;
DROP TABLE test_sessions;
DROP TABLE pending_runs;
DROP TABLE battery_items;
${SESSION_SCHEMA}
${PENDING_RUN_SCHEMA}
${BATTERY_SCHEMA}
DROP TRIGGER pending_remove_on_save;
DROP TRIGGER battery_session_saved;
INSERT INTO test_sessions (${priorSessionColumns}) SELECT ${priorSessionColumns} FROM prior_sessions;
INSERT INTO pending_runs (${priorDraftColumns}) SELECT * FROM prior_drafts;
INSERT INTO battery_items SELECT * FROM prior_items;
DROP TABLE prior_sessions;
DROP TABLE prior_drafts;
DROP TABLE prior_items;
${PENDING_RUN_SCHEMA}
${BATTERY_SCHEMA}
${ACTIVITY_SCHEMA}
${RUN_ACTIVITY_TRIGGERS}
`;
