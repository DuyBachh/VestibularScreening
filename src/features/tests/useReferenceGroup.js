import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { saveReferenceGroup, selectedReferenceGroup } from '../../services/referencePreference';
import { referenceGroups } from './referenceRanges.js';

/** @param {string|undefined} owner */
export function useReferenceGroup(owner) {
  const [value, setValue] = useState({ owner: '', group: '' });
  useFocusEffect(useCallback(() => {
    let active = true;
    if (owner && referenceGroups.length) {
      void selectedReferenceGroup(owner).then(group => {
        if (active) setValue({ owner, group: group?.id ?? '' });
      }).catch(() => { /* An unavailable preference leaves comparison disabled. */ });
    }
    return () => { active = false; };
  }, [owner]));
  /** @param {string} id */
  async function select(id) {
    if (!owner) return;
    await saveReferenceGroup(owner, id);
    setValue({ owner, group: id });
  }
  return { group: value.owner === owner ? referenceGroups.find(group => group.id === value.group) : undefined, select };
}
