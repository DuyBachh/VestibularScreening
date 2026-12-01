import { requireSupabase, sessionStorage, sessionStorageKey } from './supabase';
import { getDatabase } from './patientDatabase';
import { createClinicBackupRepository } from './clinicBackupRepository.js';

export const clinicLocal = createClinicBackupRepository(getDatabase);

/** @param {string} owner */
const preferenceKey = owner => `${sessionStorageKey}.cloud.${owner}`;
/** @param {string} owner */
export async function cloudEnabled(owner) { return (await sessionStorage.getItem(preferenceKey(owner))) === 'enabled'; }
/** @param {string} owner @param {boolean} enabled */
export function setCloudEnabled(owner, enabled) {
  return enabled ? sessionStorage.setItem(preferenceKey(owner), 'enabled') : sessionStorage.removeItem(preferenceKey(owner));
}

/** @typedef {{owner_id: string, revision: number, updated_at: string}} CloudBackup */
/** @typedef {'admin'|'clinician'} ClinicRole */
/** @typedef {{id: string, email: string, role: ClinicRole|null, confirmed: boolean}} ClinicMember */

/** @param {string} owner */
export async function loadClinic(owner) {
  const client = requireSupabase();
  const { data: member, error } = await client.from('clinic_members').select('clinic_id,role').eq('user_id', owner).maybeSingle();
  if (error) throw error;
  if (!member) return null;
  const [{ data: clinic, error: clinicError }, { data: backups, error: backupError }] = await Promise.all([
    client.from('clinics').select('name').eq('id', member.clinic_id).single(),
    client.from('clinic_backups').select('owner_id,revision,updated_at').eq('clinic_id', member.clinic_id).order('updated_at', { ascending: false }),
  ]);
  if (clinicError || backupError) throw clinicError || backupError;
  /** @type {ClinicMember[]} */ let members = [];
  let canEditRoles = false;
  if (member.role === 'admin') {
    const { data, error: memberError } = await client.rpc('list_clinic_accounts');
    if (memberError?.code === 'PGRST202') {
      const prior = await client.rpc('list_clinic_members');
      if (prior.error) throw prior.error;
      members = (/** @type {Omit<ClinicMember, 'confirmed'>[]} */ (prior.data ?? []))
        .map(entry => ({ ...entry, confirmed: true }));
    } else {
      if (memberError) throw memberError;
      members = data ?? [];
      canEditRoles = true;
    }
  }
  return { id: String(member.clinic_id), role: String(member.role), name: String(clinic.name), backups: /** @type {CloudBackup[]} */ (backups), members, canEditRoles };
}

/** @param {string} clinic @param {string} owner @param {number} revision */
export async function loadCloudBackup(clinic, owner, revision) {
  const { data, error } = await requireSupabase().from('clinic_backups').select('payload')
    .eq('clinic_id', clinic).eq('owner_id', owner).eq('revision', revision).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('backup_revision_conflict');
  return data.payload;
}

/** @param {string} owner @param {import('./clinicBackupRepository.js').ClinicSnapshot} payload @param {number} revision */
export async function writeCloudBackup(owner, payload, revision) {
  const { error } = await requireSupabase().rpc('save_clinic_backup', { p_owner: owner, p_payload: payload, p_expected_revision: revision });
  if (error) throw error;
}

/** @param {CloudBackup} backup */
export async function deleteCloudBackup(backup) {
  const { error } = await requireSupabase().rpc('delete_clinic_backup', { p_owner: backup.owner_id, p_revision: backup.revision });
  if (error) throw error;
}

/** @param {string} email */
export async function addClinicClinician(email) {
  const { error } = await requireSupabase().rpc('add_clinic_clinician', { p_email: email });
  if (error) throw error;
}

/** @param {string} id @param {ClinicRole} role */
export async function setClinicAccountRole(id, role) {
  const { error } = await requireSupabase().rpc('set_clinic_account_role', { p_user_id: id, p_role: role });
  if (error) throw error;
}
