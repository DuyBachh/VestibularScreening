import { requireSupabase } from './supabase';
import { getDatabase } from './patientDatabase';

/** @param {{message?: string}} error @param {number} status */
function isNetworkError(error, status) {
  return status === 0 || /network request failed|failed to fetch|networkerror/i.test(error.message ?? '');
}

/** @param {string} owner */
async function readOwnPatientCache(owner) {
  const db = await getDatabase();
  const cached = await db.getFirstAsync('SELECT payload FROM clinic_directory_cache WHERE owner_id=?', [owner]);
  const snapshot = cached ? JSON.parse(cached.payload) : null;
  return snapshot?.ownOnly === true && Array.isArray(snapshot.rows) ? snapshot.rows : null;
}

/** @param {string} owner @param {string} event @param {string} patientId */
async function recordPatientActivity(owner, event, patientId) {
  try {
    const db = await getDatabase();
    await db.runAsync(
      "INSERT INTO activity_events(owner_id,event,category,target_id,occurred_at) VALUES (?,?,'patient',?,?)",
      [owner, event, patientId, new Date().toISOString()],
    );
  } catch {
    // The clinic mutation already committed. Do not offer a retry of that write.
    console.warn('Could not record clinic patient activity on this device');
  }
}

/** @param {string} owner */
export async function clinicMembership(owner) {
  const { data, error } = await requireSupabase().from('clinic_members').select('clinic_id,role').eq('user_id',owner).single();
  if (error) throw error;
  return data;
}

/** @param {string} owner @param {AbortSignal} signal */
export async function listClinicPatients(owner, signal) {
  const client = requireSupabase();
  const rows = [];
  for (let offset = 0; ; offset += 200) {
    const {data,error,status} = await client.rpc('visible_clinic_patients')
      .order('id').range(offset,offset+199).abortSignal(signal);
    if (signal.aborted) return [];
    if (error && isNetworkError(error, status)) {
      const cached = await readOwnPatientCache(owner);
      if (!cached) throw error;
      return cached;
    }
    if (error || !Array.isArray(data)) throw error || new Error('invalid_patient_list');
    rows.push(...data);
    if (data.length < 200) break;
  }
  const own = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await client.from('clinic_patients')
      .select('id').eq('owner_id', owner).order('id').range(offset, offset + 199).abortSignal(signal);
    if (signal.aborted) return [];
    if (error || !data) return rows;
    own.push(...data.map(row => row.id));
    if (data.length < 200) break;
  }
  const ids = new Set(own);
  const db = await getDatabase();
  if (signal.aborted) return [];
  await db.runAsync('INSERT OR REPLACE INTO clinic_directory_cache(owner_id,payload) VALUES (?,?)',
    [owner, JSON.stringify({ ownOnly: true, rows: rows.filter(row => ids.has(row.id)) })]);
  return rows;
}

/** @param {string} patient @param {number} offset @param {AbortSignal} signal */
export async function listSharedPatientHistory(patient, offset, signal) {
  const { data, error } = await requireSupabase().rpc('clinic_patient_history', { p_patient: patient })
    .order('ended_at', { ascending: false }).order('id').range(offset, offset + 29).abortSignal(signal);
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('invalid_clinic_history');
  return /** @type {import('./clinicBackupRepository').BackupRow[]} */ (data);
}

/** @param {string} patient @param {string} session */
export async function readSharedPatientSession(patient, session) {
  const { data, error } = await requireSupabase().rpc('clinic_patient_session', { p_patient: patient, p_session: session });
  if (error) throw error;
  return /** @type {{patient: import('./patientDatabase').PatientRecord, session: import('./sessionRepository').SessionRecord}|null} */ (data);
}

/** @param {string} owner @param {string} clinician */
async function clinicianPatientScope(owner, clinician) {
  const member = await clinicMembership(owner);
  if (member.role !== 'admin') throw new Error('clinic_permission_denied');
  const client = requireSupabase();
  const { data: members, error: memberError } = await client.rpc('list_clinic_members').eq('id', clinician).maybeSingle();
  if (memberError) throw memberError;
  const match = /** @type {{role?:string,email?:string}|null} */ (members);
  if (match?.role !== 'clinician') throw new Error('clinic_permission_denied');
  return { client, clinicId: member.clinic_id, email: match.email };
}

/** @param {string} clinician */
export async function readClinicianDetails(clinician) {
  const { data, error } = await requireSupabase().rpc('clinic_clinician_details', { p_clinician: clinician }).single();
  if (error || !data) throw error || new Error('clinician_details_unavailable');
  return /** @type {{ full_name: string|null, specialty: string|null, workplace: string|null, patient_count: number }} */ (data);
}

/** @param {string} owner @param {string} clinician @param {AbortSignal} signal */
export async function listClinicianPatients(owner, clinician, signal) {
  const { client, clinicId, email } = await clinicianPatientScope(owner, clinician);
  const rows = [];
  for (let offset = 0; !signal.aborted; offset += 200) {
    const { data, error } = await client.from('clinic_patients').select('id,name,code,birth_date,gender,notes')
      .eq('clinic_id', clinicId).eq('owner_id', clinician).is('deleted_at', null).order('id').range(offset, offset + 199).abortSignal(signal);
    if (error) throw error;
    rows.push(...data.map(row => ({ ...row, owner_label: email })));
    if (data.length < 200) return rows;
  }
  return [];
}

/** @param {string} owner @param {string} id */
export async function readClinicPatient(owner,id) {
  const { data, error, status } = await requireSupabase().rpc('visible_clinic_patients').eq('id', id).maybeSingle();
  if (error && isNetworkError(error, status)) {
    const cached = await readOwnPatientCache(owner);
    if (!cached) throw error;
    return cached.find(/** @param {{id:string}} row */ row => row.id === id) ?? null;
  }
  if (error) throw error;
  return /** @type {import('./patientDatabase').PatientRecord & {owner_label?:string}|null} */ (data);
}
/** @param {string} owner @param {string} id @param {{name:string,code:string,birthDate:string,gender:string,notes:string}} form */
export async function saveClinicPatient(owner,id,form) {
  const client = requireSupabase();
  const fields = {name:form.name.trim(),code:form.code.trim().toUpperCase() || 'BN-' + Date.now().toString(36).toUpperCase(),birth_date:form.birthDate,gender:form.gender,notes:form.notes.trim()};
  const query = id ? client.from('clinic_patients').update(fields).eq('id',id)
    : client.from('clinic_patients').insert({...fields,clinic_id:(await clinicMembership(owner)).clinic_id});
  const {data,error} = await query.select('id').single();
  if (error) throw error;
  await recordPatientActivity(owner, id ? 'patient_updated' : 'patient_created', data.id);
}

/** @param {string} owner @param {string} id @param {boolean} restore */
export async function changeClinicPatientTrash(owner, id, restore) {
  const { data, error } = await requireSupabase().rpc('change_clinic_patient_trash', { patient: id, restore });
  if (error) throw error;
  if (data === true) await recordPatientActivity(owner, restore ? 'patient_restored' : 'patient_trashed', id);
  return data === true;
}

/** @param {number} offset @param {number} limit */
export async function listClinicTrash(offset, limit) {
  const { data, error } = await requireSupabase().rpc('clinic_patient_trash')
    .select('id,name,code,owner_label,expires_at')
    .order('expires_at', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('invalid_clinic_trash');
  return data;
}

/** @param {string} owner @param {string} id @param {string} expectedExpiry */
export async function removeClinicTrashPermanently(owner, id, expectedExpiry) {
  const { data, error } = await requireSupabase().rpc('delete_clinic_trash', {
    patient: id,
    expected_expiry: expectedExpiry,
  });
  if (error) throw error;
  if (data === true) await recordPatientActivity(owner, 'patient_deleted', id);
  return data === true;
}
