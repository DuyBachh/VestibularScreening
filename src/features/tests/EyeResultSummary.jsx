import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../constants/theme';
import { useLanguage } from '../language/LanguageProvider';
import { t } from '../language/language.js';
import { eyeMeasurementCompleteness, eyeResultRows, eyeRetakeReason } from './eyeResult.js';
import { useAuth } from '../auth/AuthProvider';
import { useReferenceGroup } from './useReferenceGroup';
import { referenceComparisonRows } from './referenceRanges';
import { ReferenceAssessment } from './ReferenceAssessment';

/** @param {{result: import('./eyeResult.js').EyeResult, test: string, hasRetakeBanner?: boolean}} props */
export function EyeResultSummary({ result, test, hasRetakeBanner = false }) {
  const language = useLanguage();
  const auth = useAuth();
  const { group } = useReferenceGroup(auth.isSignedIn ? auth.session?.user.id : undefined);
  const [quality, ...rows] = eyeResultRows(result, language, test);
  const measurements = eyeMeasurementCompleteness(result, test);
  const video = test === 'video-review';
  const retake = video ? null : eyeRetakeReason(result, test);
  const referenceRows = referenceComparisonRows(result, test, language, group);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>{t('Chất lượng và kết quả đo')}</Text>
    <View style={styles.quality}>
      <Text style={styles.label}>{quality[0]}</Text>
      <Text style={styles.qualityValue}>{quality[1]}</Text>
    </View>
    {measurements ? <View style={styles.review}>
      <Text style={styles.value}>{t('Đo được {0}/{1} chỉ số chính', [measurements.available, measurements.expected])}</Text>
      {!hasRetakeBanner && (retake || measurements.available === 0) ? <Text style={styles.note}>{retake === 'tracking'
        ? t('Nên đo lại với ánh sáng đều và cả hai mắt trong khung.')
        : retake === 'cues'
          ? t('Nên đo lại và nhìn theo từng lần mục tiêu đổi vị trí.')
          : t('Chưa đủ tín hiệu để tính các chỉ số chính của bài này.')}</Text> : null}
    </View> : null}
    {rows.map(([label, value]) => <View key={label} style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>)}
    {group && referenceRows.length ? <View style={styles.review}>
      <Text accessibilityRole="header" style={styles.value}>{t('Đối chiếu theo nhóm đã chọn')}</Text>
      <Text style={styles.note}>{group.name} · {group.source}</Text>
      {referenceRows.map(({ key, label, status, interval }) => <View key={key} style={styles.row}>
        <Text style={styles.label}>{label} · {interval}</Text>
        <ReferenceAssessment status={status} language={language} />
      </View>)}
    </View> : !video && !retake ? <Text style={styles.note}>{group
      ? t('Nhóm đã chọn chưa có khoảng tham chiếu cho chỉ số của bài này.')
      : t('Chưa áp dụng nhóm tham chiếu. Kiểm tra trong Cài đặt → Nhóm tham chiếu.')}</Text> : null}
    {test === 'okn' && result.metrics?.oknGain == null ? <Text style={styles.note}>
      {t('Cần đủ đoạn mắt bám theo dải và quay về ở cả hai chiều để tính kết quả OKN.')}
    </Text> : null}
    {test === 'gaze-evoked' ? <Text style={styles.note}>{result.metrics?.nystagmusDirection == null
      ? t('Chưa đủ mẫu lặp để ước tính hướng và tần số rung giật.')
      : t('Các chỉ số pha chậm và tần số lấy từ vị trí giữ nhìn có nhiều mẫu lặp nhất.')}</Text> : null}
    {test === 'smooth-pursuit' && result.metrics?.correctiveSaccades == null ? <Text style={styles.note}>
      {t('Chưa đủ khung hình rõ ở cả hai chiều để đếm lần giật mắt bù.')}
    </Text> : null}
    {test === 'anti-saccade' && result.metrics?.correctionLatency == null ? <Text style={styles.note}>
      {t('Độ trễ sửa sai chỉ có khi camera ghi nhận được cả lần nhìn sai hướng và lần quay mắt về đúng hướng trong cùng một lượt.')}
    </Text> : null}
    <Text style={styles.note}>{t(video ? 'Số liệu lấy từ các khung video đã quay. Chưa có mốc mục tiêu để tính độ trễ hoặc gain.' : 'Số liệu ước tính từ camera trong Expo Go.')}</Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, padding: 16, gap: 10 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.text },
  quality: { padding: 12, backgroundColor: colors.tint, borderRadius: 12, gap: 3 },
  qualityValue: { fontSize: 23, lineHeight: 30, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  review: { gap: 4, paddingVertical: 2 },
  row: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 9, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between' },
  label: { flexShrink: 1, color: colors.muted, fontSize: 15, lineHeight: 21 },
  value: { color: colors.text, fontWeight: '600', fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  note: { color: colors.muted, fontSize: 15, lineHeight: 21 },
});
