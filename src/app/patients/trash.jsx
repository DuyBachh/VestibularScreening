import { t, getLocale, genderLabel } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, AppState, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../features/auth/AuthProvider';
import { changeClinicPatientTrash, listClinicTrash, removeClinicTrashPermanently } from '../../services/clinicPatients';
import { patientTrash } from '../../services/patientDatabase';
import { RETENTION_MS } from '../../services/patientTrashRepository';
import { Button } from '../../components/Button';
import { colors, typography, radius, spacing } from '../../constants/theme';

const PAGE_SIZE = 30;
/** @typedef {Awaited<ReturnType<typeof listClinicTrash>>[number]} ClinicTrashPatient */

export default function PatientTrashScreen() {
  useLanguage();
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const [clinicData, setClinicData] = useState(/** @type {{owner:string, items:ClinicTrashPatient[], more:boolean}} */ ({owner:'',items:[],more:false}));
  const [clinicError, setClinicError] = useState(false);
  const [data, setData] = useState(/** @type {{owner: string, items: import('../../services/patientTrashRepository').TrashPatient[]}} */ ({ owner: '', items: [] }));
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(/** @type {{owner:string, patient:ClinicTrashPatient}|null} */ (null));
  const sequence = useRef(0);
  const lock = useRef(false);
  const items = data.owner === owner ? data.items : [];
  const clinicItems = clinicData.owner === owner ? clinicData.items : [];
  const load = useCallback(async (localOffset = 0, clinicOffset = 0, loadLocal = true, loadClinic = true) => {
    if (!owner) return;
    const token = ++sequence.current;
    setLoading(true);
    if (loadLocal) setError('');
    const localRequest = loadLocal ? patientTrash.list(owner, localOffset).then(rows => {
      if (token !== sequence.current) return;
      setData(old => ({ owner, items: localOffset && old.owner === owner ? [...old.items, ...rows] : rows }));
      setMore(rows.length === PAGE_SIZE);
    }).catch(() => {
      if (token === sequence.current) setError(t("Không mở được thùng rác trên thiết bị. Hãy thử lại."));
    }) : Promise.resolve();
    const clinicRequest = loadClinic ? listClinicTrash(clinicOffset, PAGE_SIZE).then(rows => {
      if (token !== sequence.current) return;
      setClinicData(old => ({
        owner,
        items: clinicOffset && old.owner === owner ? [...old.items, ...rows] : rows,
        more: rows.length === PAGE_SIZE,
      }));
      setClinicError(false);
    }).catch(() => {
      if (token !== sequence.current) return;
      if (!clinicOffset) setClinicData({ owner, items: [], more: false });
      setClinicError(true);
    }) : Promise.resolve();
    await Promise.all([localRequest, clinicRequest]);
    if (token === sequence.current) setLoading(false);
  }, [owner]);
  useFocusEffect(useCallback(() => {
    void load();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active' && !lock.current) void load(); });
    return () => { sequence.current++; subscription.remove(); };
  }, [load]));

  /** @param {string} id @param {boolean} permanently @param {ClinicTrashPatient} [clinicPatient] */
  async function act(id, permanently, clinicPatient) {
    if (!owner || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try {
      let changed;
      if (clinicPatient) {
        changed = permanently
          ? await removeClinicTrashPermanently(owner, id, clinicPatient.expires_at)
          : await changeClinicPatientTrash(owner, id, true);
      } else {
        changed = permanently ? await patientTrash.removePermanently(owner, id) : await patientTrash.restore(owner, id);
      }
      if (!changed) throw new Error(t("Hồ sơ không còn trong thùng rác hoặc đã hết hạn khôi phục. Hãy tải lại danh sách."));
      if (clinicPatient) setMessage(permanently ? t("Đã xóa vĩnh viễn hồ sơ.") : t("Đã khôi phục hồ sơ."));
      else setMessage(permanently ? t("Đã xóa vĩnh viễn hồ sơ và các phiên liên quan.") : t("Đã khôi phục hồ sơ cùng lịch sử kiểm tra."));
      await load();
    } catch (failure) { setError(failure instanceof Error && failure.message.startsWith(t("Hồ sơ")) ? failure.message : t("Không hoàn tất thao tác. Hãy thử lại.")); }
    finally { lock.current = false; setBusy(false); }
  }

  const rows = [
    ...items.map(patient => ({ source: /** @type {const} */ ('device'), patient, expiry: patient.deleted_at + RETENTION_MS })),
    ...clinicItems.map(patient => ({ source: /** @type {const} */ ('clinic'), patient, expiry: Date.parse(patient.expires_at) })),
  ].sort((a, b) => b.expiry - a.expiry);
  const moreClinic = clinicData.owner === owner && clinicData.more;

  return <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
    <View style={styles.header}><Text style={styles.title}>{t("Thùng rác bệnh nhân")}</Text>
      <Text style={styles.body}>{t("Bạn có thể khôi phục hồ sơ trong 30 ngày kể từ khi xóa.")}</Text>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.success}>{message}</Text> : null}
      {clinicError ? <Text accessibilityRole="alert" style={styles.error}>{t("Chưa tải được hồ sơ đã xóa từ phòng khám. Hãy thử lại.")}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
    <FlatList style={{ flex: 1 }} data={rows} keyExtractor={({source, patient}) => source + ":" + patient.id} contentContainerStyle={styles.list}
      refreshing={loading} onRefresh={() => { if (!busy) void load(); }}
      ListEmptyComponent={<Text style={styles.body}>{loading ? t("Đang tải…") : error || clinicError ? '' : t("Thùng rác đang trống.")}</Text>}
      renderItem={({ item: row }) => row.source === 'clinic' ? <View style={styles.card}>
        <Text style={styles.name}>{row.patient.name}</Text>
        <Text style={styles.body}>{row.patient.code} · {t("Phụ trách")} {row.patient.owner_label}</Text>
        <Text style={styles.body}>{t("Hạn khôi phục: ")}{new Date(row.expiry).toLocaleString(getLocale())}</Text>
        <Button disabled={busy || loading} onPress={() => { setConfirmDelete(null); void act(row.patient.id, false, row.patient); }}>{t("Khôi phục hồ sơ")}</Button>
        {confirmDelete && confirmDelete.owner === owner && confirmDelete.patient.id === row.patient.id ? <>
          <Text style={styles.error}>{t("Xóa vĩnh viễn hồ sơ {0} ({1})? Hồ sơ sẽ không thể khôi phục.", [row.patient.name, row.patient.code])}</Text>
          <Button secondary disabled={busy || loading} onPress={() => setConfirmDelete(null)}>{t("Giữ lại")}</Button>
          <Button disabled={busy || loading} onPress={() => {
            setConfirmDelete(null);
            void act(row.patient.id, true, confirmDelete.patient);
          }}>{t("Xác nhận xóa vĩnh viễn")}</Button>
        </> : <Button secondary disabled={busy || loading} onPress={() => {
          if (owner) setConfirmDelete({ owner, patient: row.patient });
        }}>{t("Xóa vĩnh viễn")}</Button>}
      </View> : <View style={styles.card}>
        <Text style={styles.name}>{row.patient.name}</Text><Text style={styles.body}>{row.patient.code} · {genderLabel(row.patient.gender)}</Text>
        <Text style={styles.body}>{row.patient.session_count} {t(" phiên được giữ cùng hồ sơ")}</Text>
        <Text style={styles.body}>{t("Đã xóa: ")}{new Date(row.patient.deleted_at).toLocaleString(getLocale())}{'\n'}{t("Hạn khôi phục: ")}{new Date(row.patient.deleted_at + RETENTION_MS).toLocaleString(getLocale())}</Text>
        <Button disabled={busy || loading} onPress={() => { void act(row.patient.id, false); }}>{t("Khôi phục hồ sơ")}</Button>
        <Button secondary disabled={busy || loading} onPress={() => Alert.alert(t("Xóa vĩnh viễn hồ sơ?"), t("{0} ({1}) và {2} phiên liên quan sẽ bị xóa khỏi thiết bị, không thể khôi phục.", [row.patient.name, row.patient.code, row.patient.session_count]), [
          { text: t("Giữ lại"), style: 'cancel' }, { text: t("Xóa vĩnh viễn"), style: 'destructive', onPress: () => { void act(row.patient.id, true); } },
        ])}>{t("Xóa vĩnh viễn")}</Button>
      </View>}
      ListFooterComponent={<View style={styles.footer}>{more || moreClinic ? <Button secondary loading={loading} disabled={busy} onPress={() => { void load(items.length, clinicItems.length, more, moreClinic); }}>{t("Xem thêm")}</Button> : null}<Button secondary disabled={busy || loading} onPress={() => { void load(); }}>{t("Tải lại thùng rác")}</Button></View>} />
  </SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, header: { padding: 20, gap: 10 },
  title: { color: colors.text, fontSize: 26, fontWeight: '700' }, body: { color: colors.muted, ...typography.body },
  list: { paddingHorizontal: spacing.xl, paddingBottom: 20, gap: 12 }, card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, padding: spacing.lg, gap: 12 },
  name: { color: colors.text, fontSize: 19, fontWeight: '700' }, footer: { gap: 12, paddingVertical: 10 }, error: { color: colors.danger, ...typography.body }, success: { color: colors.success, ...typography.body },
});
