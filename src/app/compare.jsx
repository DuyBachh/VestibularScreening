import { t } from '../features/language/language.js';
import { useLanguage } from '../features/language/LanguageProvider';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Screen } from '../components/Screen';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { RouteButton } from '../components/RouteButton';
import { useAuth } from '../features/auth/AuthProvider';
import { sessionDatabase } from '../services/sessionDatabase';
import { loadSessionComparison } from '../features/tests/sessionComparison';
import { testName, sessionDate } from '../features/tests/SessionHistoryScreen';
import { colors } from '../constants/theme';
import { MAX_TEST_DURATION_MS } from '../features/tests/testDuration';
import { compareEyeMetrics, comparisonTimeline } from '../features/tests/eyeComparison.js';
import { readEyeResult } from '../features/tests/eyeResult.js';

/** @param {{sessions: import('../services/sessionRepository').SessionRecord[]}} props */
function DurationHistory({ sessions }) {
  return <View style={styles.table}>
    <Text accessibilityRole="header" style={styles.columnTitle}>{t('Thời lượng các lượt gần đây')}</Text>
    <Text style={styles.body}>{t('Tối đa 8 lượt cùng bệnh nhân và cùng bài, theo thứ tự cũ đến mới. Biểu đồ thể hiện thời gian đã chạy.')}</Text>
    {sessions.map(session => {
      const status = session.status === 'completed' ? t('Hoàn tất') : t('Đã hủy');
      const width = /** @type {const} */ (`${Math.min(100, session.elapsed_ms / MAX_TEST_DURATION_MS * 100)}%`);
      return <View key={session.id} style={styles.metric}>
        <Text style={styles.label}>{sessionDate(session.ended_at)} · {status}</Text>
        <View style={styles.chartRow}>
          <View style={styles.track}><View style={[styles.bar, { width }, session.status === 'cancelled' && styles.cancelledBar]} /></View>
          <Text style={styles.label}>{t('{0} giây', [session.elapsed_ms / 1000])}</Text>
        </View>
      </View>;
    })}
  </View>;
}

/** @param {{label: string, before: string, after: string}} props */
function ComparisonRow({ label, before, after }) {
  useLanguage();
  return <View style={styles.metric}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.values}><Text style={styles.value}>{before}</Text><Text style={[styles.value, styles.laterValue]}>{after}</Text></View>
  </View>;
}
/** @param {import('../services/sessionRepository').SessionRecord} session */
function cameraText(session) {
  if (readEyeResult(session.eye_result)) return t('Theo dõi mắt bằng camera');
  return session.camera_status === 'not_used' ? t("Không quay") : session.camera_status === 'error' ? t("Có lỗi camera") : t("Đã xóa {0} đoạn video", [session.deleted_segments]);
}

/** @param {{earlier: import('../services/sessionRepository').SessionRecord, later: import('../services/sessionRepository').SessionRecord, history: import('../services/sessionRepository').SessionRecord[]}} props */
function EyeComparison({ earlier, later, history }) {
  const language = useLanguage();
  const [selection, setSelection] = useState('');
  const [choosingMetric, setChoosingMetric] = useState(false);
  const sessions = comparisonTimeline(history, earlier, later);
  const { catalog, values } = compareEyeMetrics(sessions, language);
  if (!catalog.length) return null;
  const active = catalog.find(([key]) => key === selection)
    ?? catalog.find(([key]) => key !== 'coverage' && values.get(earlier.id)?.has(key) && values.get(later.id)?.has(key))
    ?? catalog.find(([key]) => key !== 'coverage') ?? catalog[0];
  const [key, label] = active;
  const before = values.get(earlier.id)?.get(key), after = values.get(later.id)?.get(key);
  const trend = sessions.filter(session => values.get(session.id)?.has(key));
  const domain = Math.max(0, ...trend.map(session => Math.abs(values.get(session.id)?.get(key)?.value ?? 0))) || 1;
  const signed = trend.some(session => (values.get(session.id)?.get(key)?.value ?? 0) < 0);
  return <>
    <View style={styles.table}>
      <Text accessibilityRole="header" style={styles.title}>{t(earlier.test_id === 'npc' ? 'Kết quả NPC' : 'So sánh chỉ số mắt')}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: choosingMetric }}
        onPress={() => setChoosingMetric(value => !value)} style={styles.selector}>
        <View style={styles.selectorText}>
          <Text style={styles.label}>{t('Chỉ số đang xem')}</Text>
          <Text style={styles.pillText}>{label}</Text>
        </View>
        <Text style={styles.pillText}>{choosingMetric ? '▴' : '▾'}</Text>
      </Pressable>
      {choosingMetric ? <View style={styles.pickers}>
        {catalog.map(([option, name]) => <Pressable key={option} accessibilityRole="button"
          accessibilityState={{ selected: option === key }} onPress={() => {
            setSelection(option);
            setChoosingMetric(false);
          }}
          style={[styles.pill, option === key && styles.pillSelected]}>
          <Text style={[styles.pillText, option === key && styles.pillTextSelected]}>{name}</Text>
        </Pressable>)}
      </View> : null}
      <View style={styles.values}>
        {[{ title: t('Lượt trước'), session: earlier, measurement: before }, { title: t('Lượt sau'), session: later, measurement: after }].map(({ title, session, measurement }) => <View key={session.id} style={styles.stat}>
          <Text style={styles.label}>{title}</Text>
          <Text style={styles.statValue}>{measurement?.display ?? t('Chưa đo được')}</Text>
          <Text style={styles.hint}>{sessionDate(session.ended_at)}</Text>
        </View>)}
      </View>
    </View>
    <View style={styles.table}>
      <Text accessibilityRole="header" style={styles.title}>{t('Chỉ số qua các lượt')}</Text>
      {trend.length < 2 ? <Text style={styles.body}>{t('Cần ít nhất hai lượt có chỉ số này để xem biểu đồ.')}</Text> : null}
      {sessions.map(session => {
        const metric = values.get(session.id)?.get(key);
        const value = metric?.value;
        const marker = session.id === earlier.id ? t('Lượt trước') : session.id === later.id ? t('Lượt sau') : null;
        const width = Math.abs(value ?? 0) / domain * (signed ? 50 : 100);
        return <View key={session.id} style={styles.metric}>
          <View style={styles.chartRow}>
            <Text style={styles.trendDate}>{sessionDate(session.ended_at)}{marker ? `\n${marker}` : ''}</Text>
            <Text style={styles.label}>{metric?.display ?? t('Chưa đo được')}</Text>
          </View>
          {typeof value === 'number' && trend.length >= 2 ? <View style={styles.track}>
            {signed ? <View style={styles.zeroLine} /> : null}
            <View style={[styles.trendBar, { width: `${width}%`, left: `${signed ? value < 0 ? 50 - width : 50 : 0}%` }]} />
          </View> : null}
        </View>;
      })}
      {earlier.test_id !== 'npc' ? <Text style={styles.hint}>{t('Số liệu ước tính từ camera trong Expo Go.')}</Text> : null}
    </View>
  </>;
}
export default function CompareScreen() {
  useLanguage();
  const params = useLocalSearchParams();
  const first = typeof params.first === 'string' ? params.first : '';
  const second = typeof params.second === 'string' ? params.second : '';
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const [data, setData] = useState(/** @type {{owner: string, first: string, second: string, comparison: Awaited<ReturnType<typeof loadSessionComparison>>, history: Awaited<ReturnType<typeof sessionDatabase.list>> | null} | null} */ (null));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [details, setDetails] = useState(/** @type {boolean|null} */ (null));
  const sequence = useRef(0);
  const load = useCallback(async () => {
    if (!owner) return;
    const token = ++sequence.current;
    setLoading(true); setError(''); setData(null);
    try {
      const comparison = await loadSessionComparison(sessionDatabase.get, owner, first, second);
      const { patient_id, test_id } = comparison.earlier;
      const history = await sessionDatabase.list(owner, patient_id, 8, 0, test_id).catch(() => null);
      if (token === sequence.current) setData({ owner, first, second, comparison, history: history?.reverse() ?? null });
    } catch { if (token === sequence.current) setError(t("Không tải được hai lượt kiểm tra.")); }
    finally { if (token === sequence.current) setLoading(false); }
  }, [owner, first, second]);
  useFocusEffect(useCallback(() => { void load(); return () => { sequence.current++; }; }, [load]));
  const comparison = data && data.owner === owner && data.first === first && data.second === second ? data.comparison : null;
  const npc = comparison?.earlier.test_id === 'npc';
  const showDetails = details ?? (!npc && !(comparison && [comparison.earlier, comparison.later, ...(data?.history ?? [])]
    .some(session => readEyeResult(session.eye_result)?.total)));
  return <Screen title={t("So sánh hai lượt")}>
    {loading ? <Text style={styles.body}>{t("Đang tải hai lượt…")}</Text> : comparison ? <>
      <Card title={comparison.earlier.patient_name || t("Bệnh nhân")}>{comparison.earlier.patient_code || ''}{'\n'}{testName(comparison.earlier.test_id)}</Card>
      <EyeComparison key={`${first}:${second}`} earlier={comparison.earlier} later={comparison.later} history={data?.history ?? []} />
      <Button secondary onPress={() => setDetails(!showDetails)}>{showDetails ? t('Ẩn thông tin lượt chạy') : npc ? t('Xem ghi chú') : t('Xem thời lượng và ghi chú')}</Button>
      {showDetails ? <>
      {!npc ? <>
      <View style={styles.table}>
        <View style={styles.values}><Text style={styles.columnTitle}>{t("Lượt trước")}</Text><Text style={styles.columnTitle}>{t("Lượt sau")}</Text></View>
        <ComparisonRow label={t("Thời điểm kết thúc")} before={sessionDate(comparison.earlier.ended_at)} after={sessionDate(comparison.later.ended_at)} />
        <ComparisonRow label={t("Trạng thái")} before={comparison.earlier.status === 'completed' ? t("Hoàn tất") : t("Đã hủy")} after={comparison.later.status === 'completed' ? t("Hoàn tất") : t("Đã hủy")} />
        <ComparisonRow label={t("Thời gian thực hiện")} before={t("{0} giây", [Math.round(comparison.earlier.elapsed_ms / 1000)])} after={t("{0} giây", [Math.round(comparison.later.elapsed_ms / 1000)])} />
        {comparison.earlier.pause_count != null || comparison.later.pause_count != null ?
          <ComparisonRow label={t('Số lần tạm dừng')} before={comparison.earlier.pause_count?.toString() ?? '—'} after={comparison.later.pause_count?.toString() ?? '—'} /> : null}
        <ComparisonRow label="Camera" before={cameraText(comparison.earlier)} after={cameraText(comparison.later)} />
      </View>
      <Card title={t("Chênh lệch thời gian thực hiện")}>{comparison.deltaMs === 0 ? t("Hai lượt có cùng thời gian thực hiện.") : t("Lượt sau thực hiện {0} {1} giây so với lượt trước.", [comparison.deltaMs > 0 ? t("dài hơn") : t("ngắn hơn"), Math.abs(comparison.deltaMs) / 1000])}{'\n'}{t("Thời lượng khác nhau có thể do hủy giữa bài. Đây không phải chỉ số cải thiện hoặc suy giảm sức khỏe.")}</Card>
      {data?.history?.length ? <DurationHistory sessions={data.history} /> : <Text style={styles.body}>{t('Chưa tải được biểu đồ lượt gần đây.')}</Text>}
      </> : null}
      <Card title={t("Ghi chú lượt trước")}>{comparison.earlier.notes || t("Không có ghi chú.")}</Card>
      <Card title={t("Ghi chú lượt sau")}>{comparison.later.notes || t("Không có ghi chú.")}</Card>
      </> : null}
      <RouteButton href={{ pathname: '/sessions/[id]', params: { id: comparison.earlier.id } }}>{t("Mở chi tiết lượt trước")}</RouteButton>
      <RouteButton href={{ pathname: '/sessions/[id]', params: { id: comparison.later.id } }}>{t("Mở chi tiết lượt sau")}</RouteButton>
    </> : null}
    {error ? <><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Button secondary onPress={() => { void load(); }}>{t("Thử tải lại")}</Button></> : null}
    <RouteButton href="/history">{t("Về lịch sử kiểm tra")}</RouteButton>
  </Screen>;
}
const styles = StyleSheet.create({ table: { padding: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 18, gap: 14 },
  title: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, padding: 10, borderWidth: 1, borderColor: colors.divider, borderRadius: 12 },
  selectorText: { flex: 1, gap: 2 },
  pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center', borderRadius: 10, backgroundColor: colors.tint },
  pillSelected: { backgroundColor: colors.primary },
  pillText: { color: colors.primary, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  pillTextSelected: { color: colors.surface },
  stat: { flex: 1, borderRadius: 12, padding: 12, backgroundColor: colors.tint, gap: 6 },
  statValue: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] },
  trendDate: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 20 },
  trendBar: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.primary, borderRadius: 5 },
  zeroLine: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, backgroundColor: colors.border },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  chartRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { flex: 1, height: 10, backgroundColor: colors.tint, borderRadius: 5, overflow: 'hidden' },
  bar: { height: '100%', backgroundColor: colors.primary },
  cancelledBar: { backgroundColor: colors.danger },
  values: { flexDirection: 'row', gap: 14 }, columnTitle: { flex: 1, color: colors.primary, fontSize: 18, fontWeight: '700' },
  metric: { paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.divider, gap: 8 }, label: { fontSize: 14, lineHeight: 21, color: colors.muted, fontWeight: '600' },
  value: { flex: 1, fontSize: 16, lineHeight: 24, color: colors.text }, laterValue: { fontWeight: '600' }, body: { color: colors.muted, fontSize: 16, lineHeight: 25 }, error: { color: colors.danger, fontSize: 16, lineHeight: 25 },
});
