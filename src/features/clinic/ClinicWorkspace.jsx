import { createContext, useCallback, useContext, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { requireSupabase } from '../../services/supabase';

/** @typedef {{id: string, role: 'admin'|'clinician', name: string}} ClinicIdentity */
export const ClinicWorkspace = createContext(/** @type {{clinic: ClinicIdentity|null, loading: boolean, failed: boolean, retry: () => void}} */ ({
  clinic: null, loading: false, failed: false, retry: () => {},
}));
export const useClinicWorkspace = () => useContext(ClinicWorkspace);

/** @param {{owner?: string, children: import('react').ReactNode}} props */
export function ClinicWorkspaceProvider({ owner, children }) {
  const [state, setState] = useState(/** @type {{owner: string, attempt: number, clinic: ClinicIdentity|null, failed: boolean}|null} */ (null));
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    if (!owner) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    async function load() {
      const client = requireSupabase();
      const membership = () => client.from('clinic_members')
        .select('clinic_id,role,clinics(name)').eq('user_id', owner).abortSignal(controller.signal).maybeSingle();
      let { data, error } = await membership();
      if (!error && !data) {
        const enrolled = await client.rpc('enroll_single_clinic_clinician').abortSignal(controller.signal);
        if (!enrolled.error) ({ data, error } = await membership());
        else if (enrolled.error.code !== 'PGRST202') throw enrolled.error;
      }
      if (error) throw error;
      const relation = /** @type {{name?:string}|{name?:string}[]|null} */ (data?.clinics ?? null);
      const clinic = data && (data.role === 'admin' || data.role === 'clinician')
        ? { id: String(data.clinic_id), role: /** @type {ClinicIdentity['role']} */ (data.role),
          name: (Array.isArray(relation) ? relation[0]?.name : relation?.name) ?? '' } : null;
      if (active && owner) setState({ owner, attempt, clinic, failed: false });
    }
    void load().catch(() => { if (active && owner) setState({ owner, attempt, clinic: null, failed: true }); }).finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [owner, attempt]));
  const current = state?.owner === owner && state?.attempt === attempt ? state : null;
  return <ClinicWorkspace.Provider value={{ clinic: current?.clinic ?? null, loading: !!owner && !current,
    failed: current?.failed ?? false, retry: () => { setState(null); setAttempt(value => value + 1); } }}>
    {children}
  </ClinicWorkspace.Provider>;
}
