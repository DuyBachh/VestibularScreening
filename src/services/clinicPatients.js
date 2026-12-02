import { requireSupabase } from './supabase';

const columns = 'id,name,code,birth_date,gender,notes,owner_label';

/** @param {string} owner */
export async function clinicMembership(owner) {
  const { data, error } = await requireSupabase().from('clinic_members').select('clinic_id,role').eq('user_id',owner).single();
  if (error) throw error;
  return data;
}

/** @param {string} id */
export async function readClinicPatient(id) {
  const { data, error } = await requireSupabase().rpc('visible_clinic_patients').select(columns).eq('id',id).maybeSingle();
  if (error) throw error;
  return data;
}

/** @param {string} owner @param {string} id @param {{name:string,code:string,birthDate:string,gender:string,notes:string}} form */
export async function saveClinicPatient(owner,id,form) {
  const client = requireSupabase();
  const fields = {name:form.name.trim(),code:form.code.trim().toUpperCase() || 'BN-' + Date.now().toString(36).toUpperCase(),birth_date:form.birthDate,gender:form.gender,notes:form.notes.trim()};
  const query = id ? client.from('clinic_patients').update(fields).eq('id',id)
    : client.from('clinic_patients').insert({...fields,clinic_id:(await clinicMembership(owner)).clinic_id});
  const {error} = await query.select('id').single();
  if (error) throw error;
}

/** @param {string} id @param {boolean} restore */
export async function changeClinicPatientTrash(id, restore) {
  const { data, error } = await requireSupabase().rpc('change_clinic_patient_trash', { patient: id, restore });
  if (error) throw error;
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

/** @param {string} id @param {string} expectedExpiry */
export async function removeClinicTrashPermanently(id, expectedExpiry) {
  const { data, error } = await requireSupabase().rpc('delete_clinic_trash', {
    patient: id,
    expected_expiry: expectedExpiry,
  });
  if (error) throw error;
  return data === true;
}
