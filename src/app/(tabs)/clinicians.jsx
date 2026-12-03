import { useCallback, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Screen, styles } from '../../components/Screen';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Field } from '../../components/Field';
import { Notice } from '../../components/Notice';
import { colors } from '../../constants/theme';
import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { SettingsGroup, SettingsRow } from '../../features/settings/SettingsUI';
import { readClinicianDetails } from '../../services/clinicPatients';
import { requireSupabase } from '../../services/supabase';

/** @typedef {{id:string,email:string}} Member */
export default function CliniciansScreen() {
  useLanguage();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(/** @type {Member|null} */ (null));
  const [members, setMembers] = useState(/** @type {Member[]|null|undefined} */ (undefined));
  const [details, setDetails] = useState(/** @type {Awaited<ReturnType<typeof readClinicianDetails>>|null|undefined} */ (undefined));
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    let current = true;
    async function load() {
      const { data, error } = await requireSupabase().rpc('list_clinic_members');
      if (error) throw error;
      if (current) setMembers((data ?? []).filter(/** @param {{role:string}} member */ member => member.role === 'clinician'));
    }
    void load().catch(() => { if (current) setMembers(null); });
    return () => { current = false; };
  // An explicit retry must restart this request even when the selected values are unchanged.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]));
  useFocusEffect(useCallback(() => {
    if (!selected) return;
    let current = true;
    void readClinicianDetails(selected.id).then(profile => { if (current) setDetails(profile); })
      .catch(() => { if (current) setDetails(null); });
    return () => { current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, attempt]));
  const filtered = members?.filter(member => member.email.toLowerCase().includes(query.trim().toLowerCase()));
  const retry = () => { setMembers(undefined); setDetails(undefined); setAttempt(value => value + 1); };
  return <Screen title="Clinician">
    {selected ? <>
      <Card title={details?.full_name || selected.email}>
        {details ? <>
          {details.full_name ? <Text>{selected.email}{'\n'}</Text> : null}
          <Text>{t('Chuyên khoa')}: {details.specialty || t('Chưa bổ sung')}{'\n'}</Text>
          <Text>{t('Cơ sở làm việc')}: {details.workplace || t('Chưa bổ sung')}{'\n'}</Text>
          <Text>{t('{0} bệnh nhân', [details.patient_count])}</Text>
        </> : null}
      </Card>
      {details === undefined ? <ActivityIndicator color={colors.primary} /> : null}
      {details === null ? <><Notice error>{t('Chưa tải được danh sách. Hãy thử lại.')}</Notice><Button onPress={retry}>{t('Thử lại')}</Button></> : null}
      <Button onPress={() => router.push({ pathname: '/patients', params: { clinician: selected.id } })}>{t('Xem danh sách bệnh nhân')}</Button>
      <Button secondary onPress={() => setSelected(null)}>{t('Về danh sách Clinician')}</Button>
    </> : <>
      <Field label={t('Tìm Clinician theo email')} value={query} onChangeText={setQuery} autoCapitalize="none" />
      {members === undefined ? <ActivityIndicator color={colors.primary} /> : null}
      {members === null ? <><Notice error>{t('Chưa tải được danh sách. Hãy thử lại.')}</Notice><Button onPress={retry}>{t('Thử lại')}</Button></> : null}
      {filtered?.length === 0 ? <Text style={styles.body}>{t('Không tìm thấy Clinician.')}</Text> : null}
      {filtered?.length ? <SettingsGroup title="Clinician">
        {filtered.map(member => <SettingsRow key={member.id} title={member.email} onPress={() => { setDetails(undefined); setSelected(member); }} />)}
      </SettingsGroup> : null}
    </>}
  </Screen>;
}
