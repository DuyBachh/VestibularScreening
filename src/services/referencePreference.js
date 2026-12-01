import { sessionStorage } from './supabase';
import { referenceGroups } from '../features/tests/referenceRanges.js';

/** @param {string} owner */
const preferenceKey = owner => `reference-group.${owner}`;

/** @param {string} owner */
export async function selectedReferenceGroup(owner) {
  if (!owner || !referenceGroups.length) return undefined;
  const id = await sessionStorage.getItem(preferenceKey(owner));
  return referenceGroups.find(group => group.id === id);
}

/** @param {string} owner @param {string} id */
export async function saveReferenceGroup(owner, id) {
  const key = preferenceKey(owner);
  if (!id) return sessionStorage.removeItem(key);
  return sessionStorage.setItem(key, id);
}
