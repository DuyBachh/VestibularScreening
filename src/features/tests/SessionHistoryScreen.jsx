import { t, getLocale } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { clinicMembership, listSharedPatientHistory } from '../../services/clinicPatients';
import { Notice } from '../../components/Notice';
import { sessionDatabase } from '../../services/sessionDatabase';
import { testCatalog } from './catalog';
import { NPC_NAME } from './npcResult';
import { Screen } from '../../components/Screen';
import { Button } from '../../components/Button';
import { colors, radius, spacing, typography } from '../../constants/theme';

/** @param {string} id */
export function testName(id) { return id === 'npc' ? NPC_NAME : id === 'video-review' ? t('Phân tích video đã quay') : testCatalog.find((test) => test.id === id)?.name || id; }
/** @param {string} value */
export function sessionDate(value) { return new Date(value).toLocaleString(getLocale()); }

/** @param {{ patientId?: string }} props */
export function SessionHistoryScreen({ patientId = '' }) {
  useLanguage();
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const [data, setData] = useState(/** @type {{owner: string, patientId: string, items: import('../../services/sessionRepository').SessionRecord[]}} */ ({ owner: '', patientId: '', items: [] }));
  const [shared, setShared] = useState(/** @type {{scope:string,rows:import('../../services/clinicBackupRepository').BackupRow[],hasMore:boolean}|null} */ (null));
  const [sharedError, setSharedError] = useState('');
  const [sharedLoading, setSharedLoading] = useState(false);
  const sharedRequest = useRef(/** @type {AbortController|null} */ (null));
  const loadShared = useCallback(async (offset = 0) => {
    const prefix = 'clinic:' + owner + ':';
    if (!owner || !patientId.startsWith(prefix) || sharedRequest.current) return;
    const id = patientId.slice(prefix.length);
    const request = new AbortController();
    sharedRequest.current = request;
    if (!offset) setShared(null);
    setSharedError(''); setSharedLoading(true);
    try {
      const membership = await clinicMembership(owner);
      if (request.signal.aborted) return;
      if (membership?.role !== 'admin') { setShared(null); return; }
      const page = await listSharedPatientHistory(id, offset, request.signal);
      if (request.signal.aborted) return;
      setShared(previous => ({ scope: patientId, hasMore: page.length === 30,
        rows: offset && previous?.scope === patientId ? [...previous.rows, ...page] : page }));
    } catch {
      if (!request.signal.aborted) setSharedError(patientId);
    } finally {
      if (sharedRequest.current === request) { sharedRequest.current = null; setSharedLoading(false); }
    }
  }, [owner, patientId]);
  useFocusEffect(useCallback(() => {
    void loadShared();
    return () => { sharedRequest.current?.abort(); sharedRequest.current = null; };
  }, [loadShared]));
  const [compareMode, setCompareMode] = useState(false);
  const [selection, setSelection] = useState(/** @type {{owner: string, scope: string, items: import('../../services/sessionRepository').SessionRecord[]}} */ ({ owner: '', scope: '', items: [] }));
  const selected = selection.owner === owner && selection.scope === patientId ? selection.items : [];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const sequence = useRef(0);
  const lock = useRef(false);
  const items = data.owner === owner && data.patientId === patientId ? data.items : [];
  const load = useCallback(async (offset = 0) => {
    if (!owner || lock.current) return;
    if (offset === 0) setSelection({ owner, scope: patientId, items: [] });
    const token = ++sequence.current;
    lock.current = true; setLoading(true); setError('');
    try {
      const rows = await sessionDatabase.list(owner, patientId || null, 30, offset, undefined, true);
      if (token !== sequence.current) return;
      setData((old) => ({ owner, patientId, items: offset && old.owner === owner && old.patientId === patientId ? [...old.items, ...rows] : rows }));
      setHasMore(rows.length === 30);
    } catch { if (token === sequence.current) setError(t("Không tải được lịch sử. Hãy thử lại.")); }
    finally { if (token === sequence.current) { setLoading(false); lock.current = false; } }
  }, [owner, patientId]);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { sequence.current++; lock.current = false; };
  }, [load]));

  /** @param {import('../../services/sessionRepository').SessionRecord} item */
  function toggleSelection(item) {
    if (!owner || !item.patient_id) return;
    const found = selected.some((session) => session.id === item.id);
    const previous = selected[0];
    if (!found && (selected.length >= 2 || (previous && (previous.patient_id !== item.patient_id || previous.test_id !== item.test_id)))) return;
    setSelection({ owner, scope: patientId, items: found ? selected.filter((session) => session.id !== item.id) : [...selected, item] });
  }

  if (!owner) return <Screen title={t("Lịch sử kiểm tra")} subtitle={t("Đăng nhập để xem các lượt đã lưu của tài khoản.")}><Text style={styles.body}>{t("Chế độ xem trước không đọc dữ liệu lịch sử.")}</Text></Screen>;
  const sharedHistory = shared?.scope === patientId ? shared : null;
  const sharedFailed = !!sharedError && sharedError === patientId;
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.safe}>
    <FlatList style={styles.listView} data={items} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} refreshing={loading || sharedLoading} onRefresh={() => { void load(); void loadShared(); }}
      ListHeaderComponent={
    <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>{patientId ? t("Lịch sử bệnh nhân") : t("Lịch sử kiểm tra")}</Text>
      {sharedHistory || sharedLoading || sharedFailed ? <View style={styles.sharedSection}>
        <Text accessibilityRole="header" style={styles.patient}>{t('Lượt kiểm tra do thành viên khác sao lưu')}</Text>
        {sharedFailed ? <>
          <Notice error>{t('Không tải được lịch sử. Hãy thử lại.')}</Notice>
          <Button secondary onPress={() => { void loadShared(); }}>{t('Thử lại')}</Button>
        </> : null}
        {sharedLoading && !sharedHistory?.rows.length ? <ActivityIndicator color={colors.primary} /> : null}
        {!sharedLoading && !sharedFailed && sharedHistory?.rows.length === 0 ? <Notice>{t('Chưa có lượt kiểm tra đã sao lưu.')}</Notice> : null}
        {sharedHistory?.rows.map(row => <Pressable
          accessibilityRole="button"
          key={String(row.id)}
          style={({ pressed }) => [styles.card, styles.sharedCard, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/sessions/[id]', params: {
            id: String(row.id), clinicPatient: patientId.split(':').at(-1) ?? '',
          } })}
        >
          <Text style={styles.name}>{testName(String(row.test_id))}</Text>
          <Text style={styles.time}>{sessionDate(String(row.ended_at))}</Text>
          {!!row.notes && <Text numberOfLines={2} style={styles.body}>{row.notes}</Text>}
          <View style={styles.sharedMeta}>
            {row.status === 'completed' || row.status === 'cancelled' ? <Text style={[styles.tag, row.status === 'cancelled' && styles.cancelled]}>
              {row.status === 'completed' ? t('Hoàn tất') : t('Đã hủy')}
            </Text> : null}
            {row.elapsed_ms != null ? <Text style={styles.time}>{t('{0} giây', [Math.round(Number(row.elapsed_ms) / 1000)])}</Text> : null}
          </View>
          <Text style={styles.action}>{t('Chi tiết →')}</Text>
        </Pressable>)}
        {sharedHistory?.hasMore ? <Button secondary loading={sharedLoading} onPress={() => { void loadShared(sharedHistory.rows.length); }}>{t('Xem thêm')}</Button> : null}
      </View> : null}
      <View style={styles.historyActions}>
        <View style={styles.historyAction}><Button secondary disabled={loading} onPress={() => router.push({ pathname: '/battery-history', params: patientId ? { patientId } : {} })}>{t('Lịch sử chuỗi 6 bài')}</Button></View>
        <View style={styles.historyAction}><Button secondary disabled={loading} onPress={() => { setCompareMode(!compareMode); setSelection({ owner, scope: patientId, items: [] }); }}>{compareMode ? t("Hủy chọn so sánh") : t("So sánh hai lượt")}</Button></View>
      </View>
      {compareMode ? <Text style={styles.body}>{t("Chọn 2 lượt của cùng bệnh nhân và cùng bài. Không chọn lượt không gắn hồ sơ.")}</Text> : null}
    </View>}
      ListEmptyComponent={error ? <Text style={styles.error}>{error}</Text> : sharedLoading || sharedFailed || sharedHistory ? undefined : loading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.body}>{t("Chưa có phiên đã lưu. Chọn bệnh nhân, chạy bài và bấm Lưu vào lịch sử sau khi kết thúc.")}</Text>}
      extraData={{ compareMode, selection }}
      renderItem={({ item, index }) => {
        const date = new Date(item.ended_at);
        const firstOnDay = index === 0 || date.toDateString() !== new Date(items[index - 1].ended_at).toDateString();
        const checked = selected.some((session) => session.id === item.id);
        const anchor = selected[0];
        const compatible = !!item.patient_id && (!anchor || (anchor.patient_id === item.patient_id && anchor.test_id === item.test_id));
        const disabled = compareMode && !checked && (!compatible || selected.length >= 2);
        return <View>
          {firstOnDay ? <Text accessibilityRole="header" style={styles.day}>{date.toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text> : null}
          <Pressable accessibilityRole={compareMode ? 'checkbox' : 'button'} accessibilityState={compareMode ? { checked, disabled } : undefined}
          disabled={disabled} onPress={() => compareMode ? toggleSelection(item) : router.push({ pathname: '/sessions/[id]', params: { id: item.id } })}
          style={({ pressed }) => [styles.card, checked && styles.checked, disabled && styles.unavailable, pressed && styles.pressed]}>
          <View style={styles.row}><Text style={styles.name}>{testName(item.test_id)}</Text>{compareMode ? <Text style={styles.action}>{checked ? t("✓ Đã chọn") : disabled ? compatible ? t("Đã đủ 2 lượt") : t("Không phù hợp") : t("○ Chọn")}</Text> : null}</View>
          <Text style={styles.patient}>{item.patient_name || t("Không gắn hồ sơ")}{item.patient_code ? ` · ${item.patient_code}` : ''}</Text>
          <Text style={styles.time}>{date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })}</Text>
          <View style={styles.row}><Text style={[styles.tag, item.status !== 'completed' && styles.cancelled]}>{item.test_id === 'npc' ? t('Kết quả NPC') : `${item.status === 'completed' ? t("Hoàn tất") : t("Đã hủy")} · ${Math.round(item.elapsed_ms / 1000)}${t(" giây")}`}</Text>{!compareMode ? <Text style={styles.action}>{t("Chi tiết →")}</Text> : null}</View>
          {compareMode && !compatible ? <Text style={styles.body}>{!item.patient_id ? t("Lượt không gắn hồ sơ không dùng để so sánh.") : t("Khác bệnh nhân hoặc bài với lượt đã chọn.")}</Text> : null}
          {item.camera_status === 'error' ? <Text style={styles.error}>{t("Có lỗi camera")}</Text> : null}
          {item.notes ? <Text numberOfLines={2} style={styles.body}>{item.notes}</Text> : null}
        </Pressable></View>;
      }}
      ListFooterComponent={<View style={styles.footer}>{error && items.length ? <Text style={styles.error}>{error}</Text> : null}
        {error ? <Button secondary onPress={() => { void load(); }}>{t("Tải lại")}</Button> : hasMore ? <Button secondary loading={loading} onPress={() => { void load(items.length); }}>{t("Xem thêm")}</Button> : null}

      </View>} />
    {compareMode ? <View style={styles.compareBar}><Text style={styles.body}>{t("Đã chọn ")}{selected.length}{t("/2 lượt")}</Text>
      <Button disabled={selected.length !== 2 || loading} onPress={() => { if (selected.length === 2) router.push({ pathname: '/compare', params: { first: selected[0].id, second: selected[1].id } }); }}>{t("So sánh hai lượt đã chọn")}</Button>
    </View> : null}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  historyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  historyAction: { flexGrow: 1, flexBasis: 145 },
  sharedSection: { gap: spacing.md },
  sharedCard: { minHeight: 48 },
  sharedMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  day: { color: colors.primary, fontSize: 17, lineHeight: 25, fontWeight: '700', marginTop: 8, marginBottom: 8 },
  time: { color: colors.muted, fontSize: 16, lineHeight: 22 }, pressed: { backgroundColor: colors.tint },
  cancelled: { color: colors.danger, backgroundColor: colors.dangerTint },
  listView: { flex: 1 },
  checked: { borderColor: colors.primary, backgroundColor: colors.tint, borderWidth: 2 }, unavailable: { backgroundColor: '#EDF1F5' }, compareBar: { padding: 16, gap: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  safe: { flex: 1, backgroundColor: colors.background }, header: { paddingTop: spacing.lg, gap: spacing.md }, title: { ...typography.heading, fontWeight: '700', color: colors.text }, list: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.md },
  card: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.divider, gap: spacing.sm }, name: { color: colors.text, fontSize: 20, fontWeight: '700' }, patient: { color: colors.text, ...typography.body, fontWeight: '600' },
  body: { color: colors.muted, ...typography.body }, row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm }, tag: { color: colors.success, backgroundColor: colors.successTint, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.control, ...typography.label, fontWeight: '600' }, action: { color: colors.primary, ...typography.label, fontWeight: '700' },
  error: { color: colors.danger, fontSize: 16, lineHeight: 23 }, footer: { paddingVertical: 14, gap: 12 },
});
