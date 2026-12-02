import { sessionStorage } from './supabase';
import { referenceGroups } from '../features/tests/referenceRanges.js';

/** @param {string} owner */
const preferenceKey = owner => `reference-group.${owner}`;
const defaultGroupId = 'adult-western';
const disabledPreference = '.disabled';

/** @param {string} owner */
export async function selectedReferenceGroup(owner) {
  if (!owner || !referenceGroups.length) return undefined;
  const id = await sessionStorage.getItem(preferenceKey(owner));
  if (id === disabledPreference) return undefined;
  return referenceGroups.find(group => group.id === id)
    ?? referenceGroups.find(group => group.id === defaultGroupId);
}

/** @param {string} owner @param {string} id */
export async function saveReferenceGroup(owner, id) {
  const key = preferenceKey(owner);
  return sessionStorage.setItem(key, id || disabledPreference);
}
