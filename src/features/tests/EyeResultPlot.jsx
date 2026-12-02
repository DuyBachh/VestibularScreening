import { useLanguage } from '../language/LanguageProvider';
import { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t } from '../language/language.js';
import { eyePlotSegments } from './eyeResult.js';
import { colors } from '../../constants/theme';

const height = 128;

/** @param {{trace?: import('./eyeResult.js').EyePoint[], durationMs: number}} props */
function EyeResultPlotView({ trace, durationMs }) {
  useLanguage();
  const [width, setWidth] = useState(0);
  if (!trace?.length || !durationMs) return null;
  const axes = eyePlotSegments(trace, durationMs);
  return <View style={styles.group}>
    <Text style={styles.heading}>{t('Vị trí mắt theo thời gian')}</Text>
    <Text style={styles.label}>{t('Xanh đậm · Ngang    Cam · Dọc')}</Text>
    <View style={styles.chart} accessible accessibilityRole="image" accessibilityLabel={t('Đồ thị vị trí mắt chuẩn hóa')}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.midline} />
      {width > 0 ? axes.flatMap((segments, axis) => segments.flatMap((segment, group) => segment.map((point, index) => {
        const previous = segment[index - 1] ?? point;
        const dx = (point.x - previous.x) * width, dy = (point.y - previous.y) * height;
        const length = Math.max(2, Math.hypot(dx, dy));
        return <View key={`${axis}-${group}-${index}`} style={[styles.line, {
          left: (point.x + previous.x) * width / 2 - length / 2,
          top: (point.y + previous.y) * height / 2, width: length,
          backgroundColor: axis === 0 ? '#164e63' : '#b45309',
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        }]} />;
      }))) : null}
    </View>
    <View style={styles.axis}><Text style={styles.label}>0 s</Text><Text style={styles.label}>{durationMs / 1000} s</Text></View>
    <Text style={styles.label}>{t('Vị trí chuẩn hóa theo ảnh camera. Khoảng trống là đoạn thiếu mẫu.')}</Text>
  </View>;
}
export const EyeResultPlot = memo(EyeResultPlotView);

const styles = StyleSheet.create({
  group: { gap: 6, padding: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  heading: { color: colors.text, fontSize: 18, fontWeight: '700' },
  chart: { height, position: 'relative', borderRadius: 8, backgroundColor: '#edf4f7', overflow: 'hidden' },
  label: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  line: { position: 'absolute', height: 2 },
  midline: { position: 'absolute', top: height / 2, left: 0, right: 0, height: 1, backgroundColor: '#ccdbe6' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
