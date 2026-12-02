import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../../components/Screen';
import { Button } from '../../components/Button';
import { colors } from '../../constants/theme';
import { useLanguage } from '../language/LanguageProvider';
import { t } from '../language/language.js';
import { analyzeEyeTrace } from './eyeTrace.js';
import { traceEventReason, traceMethodDescription, traceMetricRows, traceNumber } from './analysisPresentation.js';
import { TraceChart } from './TraceChart';
import { buildTraceReport } from './traceReport.js';
import { exportTraceReport } from '../../services/traceReportExport';
import { LearningFold } from '../guide/LearningUI';

import { TrackingDemo } from './TrackingDemo';
import { demoSignalDetails } from './calibratedDemo';

export function AnalysisScreen() {
  const language = useLanguage();
  const [mode, setMode] = useState(/** @type {'pursuit' | 'saccades'} */ ('pursuit'));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [showMethod, setShowMethod] = useState(false);
  const [result, setResult] = useState(/** @type {ReturnType<typeof analyzeEyeTrace> | null} */ (null));
  const signal = result ? demoSignalDetails(result) : null;
  const current = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useFocusEffect(useCallback(() => { current.current++; return () => { current.current++; }; }, []));

  function restart() {
    setResult(null);
    setError('');
    setShowEvents(false);
  }
  /** @param {'pursuit' | 'saccades'} next */
  function changeMode(next) {
    if (next === mode || busy) return;
    setMode(next);
    restart();
  }
  async function exportPdf() {
    if (!result || busy) return;
    const html = buildTraceReport({ analysis: result, sample: true, generatedAt: new Date(), language, metrics: traceMetricRows(result), method: traceMethodDescription() });
    const generation = current.current;
    const isCurrent = () => mounted.current && current.current === generation;
    setBusy(true); setError('');
    try { await exportTraceReport(html, isCurrent); }
    catch { if (isCurrent()) setError(t('Không xuất được PDF. Hãy thử lại trên điện thoại.')); }
    finally { if (mounted.current) setBusy(false); }
  }
  return <Screen title={t('Mô phỏng theo dõi mắt')} subtitle={t('Tập hiệu chỉnh, theo dõi tín hiệu và đọc báo cáo trên dữ liệu mẫu.')}>
    <View style={styles.card}>
      <Text style={styles.heading}>{t('Chọn bài mô phỏng')}</Text>
      <View style={styles.modes}>{(['pursuit', 'saccades']).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value, disabled: busy }} disabled={busy} onPress={() => changeMode(/** @type {'pursuit' | 'saccades'} */ (value))} style={[styles.mode, mode === value && styles.selected]}><Text style={[styles.modeText, mode === value && styles.selectedText]}>{value === 'pursuit' ? 'Smooth Pursuit' : 'Horizontal Saccades'}</Text></Pressable>)}</View>
      <Text style={styles.body}>{t('Chỉ phục vụ nghiên cứu thuật toán. Không dùng để phân loại bình thường/bất thường hoặc chẩn đoán. Ứng dụng chưa theo dõi đồng tử từ camera.')}</Text>
    </View>
    {!result ? <View style={styles.card}>
      <TrackingDemo key={mode} mode={mode} onResult={data => setResult(analyzeEyeTrace(data, mode))} />
    </View> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {result ? <>
      <View style={styles.card}>
        <Text style={styles.tag}>{t('DỮ LIỆU MÔ PHỎNG · DEMO')}</Text>
        <Text style={styles.heading}>{t('Kiểm tra dữ liệu đầu vào')}</Text>
        {signal ? <Text style={styles.body}>{t(signal.label)}{signal.range ? ` · ${t('Mẫu mất tín hiệu từ {0} đến {1} ms', signal.range)}` : ''}</Text> : null}
        <Text style={styles.body}>{t('{0} mẫu · {1} Hz trung vị · {2}% mẫu hợp lệ · khoảng mất mẫu lớn nhất {3} ms', [result.quality.sampleCount, traceNumber(result.quality.sampleHz, 1), traceNumber(result.quality.validRatio * 100, 1), traceNumber(result.quality.maxGapMs, 0)])}</Text>
        <Text style={styles.body}>{result.quality.ready ? t('Đạt điều kiện tính toán của thuật toán, không xác nhận chất lượng tracking lâm sàng.') : t('Dữ liệu không đủ điều kiện tính toán. Chỉ hiển thị đồ thị; không suy ra chỉ số.')}</Text>
        {signal && !result.quality.ready ? <Text style={styles.error}>{t('Khoảng trống giữa các mẫu hợp lệ vượt giới hạn 250 ms.')}</Text> : null}
        <TraceChart samples={result.samples} />
      </View>
      <View style={styles.card}>
        <Text style={styles.heading}>{t('Chỉ số từ dữ liệu mô phỏng')}</Text>
        {traceMetricRows(result).map((metric) => <View style={styles.metric} key={metric.label}><Text style={styles.metricLabel}>{metric.label}</Text><Text style={styles.metricValue}>{metric.value} {metric.unit}</Text></View>)}
        {result.quality.ready ? <Text style={styles.body}>{mode === 'pursuit' ? t('Đáp án mẫu: gain vận tốc 0,80. Đây là dữ liệu tạo bằng công thức, không phải số đo bệnh nhân.') : t('Đáp án mẫu: 2 đáp ứng, độ trễ 200 ms, vận tốc đỉnh trung bình 187,5°/s, gain biên độ 1,00. Không phải số đo bệnh nhân.')}</Text> : null}
        {result.events.length ? <LearningFold title={t('Chi tiết từng bước mục tiêu')} summary={t('Đáp ứng và lý do loại khỏi phép tính')} expanded={showEvents} onPress={() => setShowEvents((value) => !value)}>
          {result.events.slice(0, 30).map((event, i) => <View key={event.timeMs} style={styles.event}><Text style={styles.body}>{t('Bước {0} · {1} ms', [i + 1, traceNumber(event.timeMs, 0)])}</Text><Text style={styles.body}>{event.reason ? traceEventReason(event.reason) : t('Độ trễ {0} ms · đỉnh {1}°/s · gain {2}', [traceNumber(event.latencyMs, 0), traceNumber(event.peakVelocity, 1), traceNumber(event.displacementGain)])}</Text></View>)}
          {result.events.length > 30 ? <Text style={styles.body}>{t('Hiển thị 30 bước đầu; chỉ số tổng hợp dùng toàn bộ bước đủ điều kiện.')}</Text> : null}
        </LearningFold> : null}
        <Button secondary disabled={busy} onPress={restart}>{t('Chạy lại')}</Button>
        <Button loading={busy} onPress={() => { void exportPdf(); }}>{t('Xuất báo cáo phân tích PDF')}</Button>
      </View>
    </> : null}
    <LearningFold title={t('Phương pháp và giới hạn')} summary={t('Cách đọc kết quả mô phỏng')} expanded={showMethod} onPress={() => setShowMethod((value) => !value)}>
      <Text style={styles.body}>{traceMethodDescription()}</Text>
      <Text style={styles.body}>{t('Điều kiện tính: tần số trung vị ≥20 Hz, ít nhất 80% mẫu hợp lệ, không có khoảng mất mẫu trên 250 ms. Không tính vận tốc qua khoảng mẫu trên 100 ms. Đây là điều kiện kỹ thuật, không chứng nhận chất lượng tín hiệu.')}</Text>
      <Text style={styles.body}>{t('Báo cáo dùng dữ liệu góc mô phỏng trên một trục. Dấu — biểu thị chỉ số thiếu dữ liệu.')}</Text>
      <Text style={styles.body}>{t('Kết quả demo chỉ giữ trong bộ nhớ của màn này.')}</Text>
    </LearningFold>
  </Screen>;
}
const styles = StyleSheet.create({
  card: { borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, padding: 17, gap: 14 }, heading: { color: colors.text, fontSize: 19, lineHeight: 27, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, color: colors.muted }, tag: { color: colors.primary, fontWeight: '700', fontSize: 15, lineHeight: 21 }, modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mode: { flexGrow: 1, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, padding: 13, minHeight: 48 }, selected: { backgroundColor: colors.primary }, modeText: { color: colors.primary, textAlign: 'center', fontWeight: '600', fontSize: 15 }, selectedText: { color: '#FFFFFF' },
  error: { color: colors.danger, lineHeight: 23, fontSize: 15 },
  metric: { gap: 5, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }, metricLabel: { color: colors.muted, fontSize: 15, lineHeight: 22 }, metricValue: { color: colors.text, fontWeight: '700', fontSize: 25, lineHeight: 33, fontVariant: ['tabular-nums'] },
  event: { paddingVertical: 10, gap: 3, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
});
