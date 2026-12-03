import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Notice } from '../../components/Notice';
import { Screen } from '../../components/Screen';
import { colors, radius, spacing, typography } from '../../constants/theme';
import { SettingsGroup, SettingsRow } from '../settings/SettingsUI';
import { requireSupabase } from '../../services/supabase';
import { t } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { sessionDate, testName } from '../tests/SessionHistoryScreen';
import { useClinicWorkspace } from './ClinicWorkspace';

/** @typedef {{clinicians: number, patients: number, completed: number, cancelled: number, recent: {test_id:string,ended_at:string,status:string}[]}} Overview */

export function AdminOverview() {
  useLanguage();
  const { clinic } = useClinicWorkspace();
  const clinicId = clinic?.id;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(/** @type {{attempt: number, data: Overview|(Pick<Overview, 'clinicians'|'patients'> & {recent?:never})|null}|null} */ (null));
  useFocusEffect(useCallback(() => {
    let current = true;
    async function load() {
      const client = requireSupabase();
      const { data, error } = await client.rpc('clinic_overview');
      if (error?.code === 'PGRST202' && clinicId) {
        const [members, patients] = await Promise.all([
          client.rpc('list_clinic_members', undefined, { count: 'exact', head: true }).eq('role', 'clinician'),
          client.from('clinic_patients').select('id', { count: 'exact', head: true }).eq('clinic_id', clinicId),
        ]);
        if (members.error || patients.error || members.count == null || patients.count == null) {
          throw members.error || patients.error || new Error('overview_counts_unavailable');
        }
        if (current) setState({ attempt, data: { clinicians: members.count, patients: patients.count } });
        return;
      }
      if (error || !data) throw error || new Error('overview_unavailable');
      if (current) setState({ attempt, data });
    }
    void load().catch(() => { if (current) setState({ attempt, data: null }); });
    return () => { current = false; };
  }, [attempt, clinicId]));
  const data = state?.attempt === attempt ? state.data : undefined;
  return <Screen title={t('Tổng quan')} subtitle={clinic?.name}>
    {data === undefined ? <ActivityIndicator accessibilityLabel={t('Đang tải…')} color={colors.primary} /> : null}
    {data === null ? <>
      <Notice error>{t('Chưa tải được tổng quan phòng khám.')}</Notice>
      <Button secondary onPress={() => setAttempt(value => value + 1)}>{t('Thử lại')}</Button>
    </> : null}
    {data ? <>
      <View style={styles.tiles}>
        <View style={styles.tile}><Text style={styles.number}>{data.clinicians}</Text><Text style={styles.label}>Clinician</Text></View>
        <View style={styles.tile}><Text style={styles.number}>{data.patients}</Text><Text style={styles.label}>{t('Bệnh nhân')}</Text></View>
      </View>
      {data.recent ? <>
      <Card title={t('Lượt kiểm tra đã sao lưu')}>
        {`${data.completed + data.cancelled} · ${t('Hoàn tất')}: ${data.completed} · ${t('Đã hủy')}: ${data.cancelled}`}
      </Card>
      <Card title={t('Hoạt động gần đây')}>
        {data.recent.length ? data.recent.map(row => `${testName(row.test_id)} · ${sessionDate(row.ended_at)} · ${t(row.status === 'completed' ? 'Hoàn tất' : 'Đã hủy')}`).join('\n') : t('Chưa có lượt kiểm tra đã sao lưu.')}
      </Card>
      </> : null}
    </> : null}
    <SettingsGroup title={t('Lối tắt quản lý')}>
      <SettingsRow title={t('Hồ sơ bệnh nhân')} onPress={() => router.push('/patients')} />
      <SettingsRow title="Clinician" onPress={() => router.push('/clinicians')} />
      <SettingsRow title={t('Phòng khám và đám mây')} onPress={() => router.push('/clinic-cloud')} />
    </SettingsGroup>
  </Screen>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexGrow: 1, flexBasis: 130, padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.tint, borderRadius: radius.surface },
  number: { color: colors.primary, fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { color: colors.text, ...typography.label },
});
