import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../components/Screen';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { colors } from '../constants/theme';
import { useAuth } from '../features/auth/AuthProvider';
import { normalizeEmail, validateEmail } from '../features/auth/validation';
import { useLanguage } from '../features/language/LanguageProvider';
import { t } from '../features/language/language.js';
import { addClinicClinician, clinicLocal, cloudEnabled, deleteCloudBackup, loadClinic, loadCloudBackup, setClinicAccountRole, setCloudEnabled, writeCloudBackup } from '../services/clinicCloud';
import { readClinicSnapshot } from '../services/clinicBackupRepository.js';

/** @param {unknown} error */
function errorMessage(error) {
  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (message.includes('backup_revision_conflict')) return t('Bản sao đã thay đổi. Tải lại rồi thử lại.');
  if (message === 'device_not_empty') return t('Khôi phục cần tài khoản chưa có dữ liệu trên thiết bị này.');
  if (message === 'confirmed_account_required') return t('Cần email của tài khoản đã xác nhận.');
  if (message === 'account_already_in_clinic') return t('Tài khoản đã thuộc một phòng khám.');
  if (message === 'invalid_backup') return t('Bản sao không hợp lệ hoặc vượt dung lượng cho phép.');
  return t('Không thể thực hiện thao tác đám mây. Kiểm tra mạng và quyền phòng khám, rồi thử lại.');
}

export default function ClinicCloudScreen() {
  const auth = useAuth();
  return auth.isSignedIn && auth.session ? <ClinicCloud key={auth.session.user.id} owner={auth.session.user.id} /> : null;
}

/** @param {{owner: string}} props */
function ClinicCloud({ owner }) {
  const language = useLanguage();
  const auth = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clinic, setClinic] = useState(/** @type {Awaited<ReturnType<typeof loadClinic>>} */ (null));
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(/** @type {{owner: string, names: string[], sessions: number}|null} */ (null));
  const current = useRef(false);
  const lock = useRef(false);
  useLayoutEffect(() => {
    current.current = auth.isSignedIn && !auth.endingSession && auth.session?.user.id === owner;
    return () => { current.current = false; };
  }, [auth.isSignedIn, auth.endingSession, auth.session?.user.id, owner]);
  const reload = useCallback(async () => {
    try {
      const [on, latest] = await Promise.all([cloudEnabled(owner), loadClinic(owner)]);
      if (current.current) { setEnabled(on); setClinic(latest); setLoaded(true); }
    } catch (failure) { if (current.current) setError(errorMessage(failure)); }
  }, [owner]);
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const own = clinic?.backups.find(backup => backup.owner_id === owner);
  const date = (/** @type {string} */ value) => new Date(value).toLocaleString(language === 'en' ? 'en-US' : 'vi-VN');
  const label = (/** @type {string} */ id) => clinic?.members.find(member => member.id === id)?.email || id;

  /** @param {() => Promise<void>} job */
  async function work(job) {
    if (lock.current || !current.current) return;
    lock.current = true;
    setBusy(true); setMessage(''); setError('');
    try { await job(); }
    catch (failure) { if (current.current) setError(errorMessage(failure)); }
    finally { lock.current = false; if (current.current) setBusy(false); }
  }

  /** @param {import('../services/clinicCloud').ClinicMember} member */
  function changeRole(member) {
    const roles = /** @type {const} */ (['admin', 'clinician']);
    Alert.alert(t('Đổi vai trò'), member.email, [
      { text: t('Hủy'), style: 'cancel' },
      ...roles.filter(role => role !== member.role).map(role => ({
        text: role === 'admin' ? 'Admin' : 'Clinician',
        onPress: () => {
          const apply = () => { void work(async () => {
            await setClinicAccountRole(member.id, role);
            await reload();
            if (current.current) setMessage(t('Đã cập nhật vai trò.'));
          }); };
          if (role === 'admin') {
            Alert.alert(t('Cấp quyền Admin?'), t('{0} sẽ có thể quản lý tài khoản và xem bản sao lưu của phòng khám.', [member.email]), [
              { text: t('Hủy'), style: 'cancel' }, { text: t('Cấp quyền Admin'), onPress: apply },
            ]);
          } else apply();
        },
      })),
    ]);
  }

  function backup() {
    if (!enabled || !clinic) return;
    Alert.alert(t('Sao lưu lên đám mây?'), t('Bản sao gồm hồ sơ, kết quả, ghi chú, logo và chuỗi đã kết thúc. Admin của phòng khám có thể xem bản sao. Chỉ dùng dữ liệu giả lập.'), [
      { text: t('Ở lại'), style: 'cancel' },
      { text: t('Sao lưu ngay'), onPress: () => { void work(async () => {
        const snapshot = await clinicLocal.snapshot(owner, () => current.current);
        if (!snapshot.data.patients.length && !snapshot.data.test_sessions.length && !snapshot.data.report_branding.length && !snapshot.data.battery_runs.length) {
          if (current.current) setError(t('Thiết bị chưa có dữ liệu để sao lưu.'));
          return;
        }
        if (!current.current) return;
        await writeCloudBackup(owner, snapshot, own?.revision ?? 0);
        await reload();
        if (current.current) setMessage(t('Đã sao lưu lên đám mây.'));
      }); } },
    ]);
  }

  function restore() {
    if (!clinic || !own) return;
    Alert.alert(t('Khôi phục bản sao?'), [
      t('App chỉ khôi phục bản sao của bạn vào tài khoản chưa có dữ liệu cục bộ. Dữ liệu đang có sẽ không bị ghi đè.'),
      t('Hồ sơ quá hạn trong Thùng rác sẽ được bỏ qua.'),
    ].join('\n'), [
      { text: t('Ở lại'), style: 'cancel' },
      { text: t('Khôi phục'), onPress: () => { void work(async () => {
        const snapshot = await loadCloudBackup(clinic.id, owner, own.revision);
        await clinicLocal.restore(owner, snapshot, () => current.current);
        if (current.current) setMessage(t('Đã khôi phục. Mở Bệnh nhân hoặc Lịch sử để xem.'));
      }); } },
    ]);
  }

  /** @param {import('../services/clinicCloud').CloudBackup} backup */
  function remove(backup) {
    Alert.alert(t('Xóa bản sao đám mây?'), t('Thao tác này xóa bản sao trên máy chủ. Dữ liệu trên thiết bị vẫn được giữ.'), [
      { text: t('Ở lại'), style: 'cancel' },
      { text: t('Xóa bản sao'), style: 'destructive', onPress: () => { void work(async () => {
        await deleteCloudBackup(backup);
        setPreview(null);
        await reload();
        if (current.current) setMessage(t('Đã xóa bản sao trên máy chủ.'));
      }); } },
    ]);
  }

  return <Screen title={t('Phòng khám và đám mây')}>
    {!loaded && !error ? <Text style={styles.body}>{t('Đang tải…')}</Text> : null}
    {loaded && !clinic ? <Text style={styles.body}>{t('Tài khoản chưa thuộc phòng khám. Liên hệ Admin để được thêm quyền.')}</Text> : null}
    {clinic ? <>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{clinic.name}</Text>
        <Text style={styles.body}>{clinic.role === 'admin' ? 'Admin' : 'Clinician'}</Text>
        {clinic.role === 'clinician' ? <Text style={styles.body}>{t('Bạn có thể sao lưu dữ liệu của mình. Liên hệ Admin nếu cần thay đổi quyền phòng khám.')}</Text> : null}
      </View>
      {clinic.role === 'admin' ?
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t(clinic.canEditRoles ? 'Tài khoản ứng dụng' : 'Thành viên phòng khám')}</Text>
          {clinic.members.map(member => <View key={member.id} style={styles.item}>
            <Text selectable style={styles.heading}>{member.email}</Text>
            <Text style={styles.body}>
              {member.role === 'admin' ? 'Admin' : member.role === 'clinician' ? 'Clinician' : t('Chưa có vai trò')}
              {member.id === owner ? ` · ${t('Bạn')}` : !member.confirmed ? ` · ${t('Email chưa xác nhận')}` : ''}
            </Text>
            {clinic.canEditRoles && member.id !== owner ? <>
              <Button secondary={!member.confirmed} disabled={busy || !member.confirmed} onPress={() => changeRole(member)}>{t('Đổi vai trò')}</Button>
              {!member.confirmed ? <Text style={styles.body}>{t('Tài khoản cần xác nhận email trước khi đổi vai trò.')}</Text> : null}
            </> : null}
          </View>)}
          {!clinic.canEditRoles ? <>
          <Field label={t('Email Clinician đã xác nhận')} value={email} onChangeText={setEmail} keyboardType="email-address" maxLength={254} editable={!busy} />
          <Button secondary disabled={busy} onPress={() => {
            const invalid = validateEmail(email);
            if (invalid) { setError(invalid); return; }
            void work(async () => { await addClinicClinician(normalizeEmail(email)); setEmail(''); await reload(); });
          }}>{t('Thêm Clinician')}</Button>
          </> : null}
        </View> : null}
      <View style={styles.card}>
        <View style={styles.row}><Text style={styles.heading}>{t('Bật sao lưu đám mây')}</Text>
          <Switch accessibilityLabel={t('Bật sao lưu đám mây')} value={enabled} disabled={busy} onValueChange={value => {
            void work(async () => { await setCloudEnabled(owner, value); if (current.current) setEnabled(value); });
          }} />
        </View>
        <Text style={styles.body}>{t('Sao lưu được thực hiện khi bạn bấm nút. Tắt sao lưu sẽ giữ bản sao đã có để khôi phục.')}</Text>
        <Text style={styles.body}>{own ? date(own.updated_at) : t('Chưa có bản sao của bạn.')}</Text>
        <Button disabled={!enabled || busy} onPress={backup}>{t('Sao lưu ngay')}</Button>
        {own ? <>
          <Button secondary disabled={busy} onPress={() => { void work(async () => {
            const { data } = readClinicSnapshot(await loadCloudBackup(clinic.id, owner, own.revision));
            if (current.current) setMessage(t('Đã đọc bản sao: {0} hồ sơ, {1} lượt kiểm tra.', [data.patients.length, data.test_sessions.length]));
          }); }}>{t('Kiểm tra bản sao')}</Button>
          <Button secondary disabled={busy} onPress={restore}>{t('Khôi phục')}</Button>
          <Button secondary disabled={busy} onPress={() => remove(own)}>{t('Xóa bản sao')}</Button>
        </> : null}
      </View>
      {clinic.role === 'admin' ?
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>{t('Bản sao phòng khám')}</Text>
          {clinic.backups.filter(entry => entry.owner_id !== owner).map(entry => <View key={entry.owner_id} style={styles.item}>
            <Text style={styles.body}>{label(entry.owner_id)}{'\n'}{date(entry.updated_at)}</Text>
            <Button secondary disabled={busy} onPress={() => { void work(async () => {
              const data = readClinicSnapshot(await loadCloudBackup(clinic.id, entry.owner_id, entry.revision)).data;
              if (current.current) setPreview({ owner: entry.owner_id, names: data.patients.slice(0, 12).map(row => String(row.name)), sessions: data.test_sessions.length });
            }); }}>{t('Xem bản sao')}</Button>
            {preview?.owner === entry.owner_id ? <Text style={styles.body}>{preview.names.join('\n')}{'\n'}{t('{0} lượt kiểm tra', [preview.sessions])}</Text> : null}
            <Button secondary disabled={busy} onPress={() => remove(entry)}>{t('Xóa bản sao')}</Button>
          </View>)}
        </View> : null}
    </> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {message ? <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text> : null}
    <Button secondary disabled={busy} onPress={() => { void work(reload); }}>{t('Tải lại')}</Button>
  </Screen>;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.divider },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  heading: { color: colors.text, fontSize: 18, lineHeight: 26, fontWeight: '700', flexShrink: 1 },
  body: { color: colors.muted, fontSize: 16, lineHeight: 22 },
  item: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderColor: colors.divider },
  error: { color: colors.danger, fontSize: 16, lineHeight: 22 },
});
