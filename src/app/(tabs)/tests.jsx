import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { testInstructionTitle } from '../../features/tests/testPresentation';
import { testDurationMs } from '../../features/tests/testDuration';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, typography, radius, spacing, minimumTouchSize } from '../../constants/theme';
import { supportedTests } from '../../features/tests/catalog';
import { ExerciseCard } from '../../features/tests/ExerciseCard';
import { LearningScreen, learningStyles } from '../../features/guide/LearningUI';

const exercises = [...supportedTests, { id: 'npc', name: 'Near Point of Convergence', description: 'Đưa mục tiêu lại gần rồi ra xa để ghi hai khoảng cách.' }];
// Coordinates describe target positions in a fixed-size illustration, independent of the measurement protocol.
/** @type {Record<string, number[][]>} */
const targets = {
  'smooth-pursuit': [[-60, 0], [-40, 0], [-20, 0], [0, 0], [20, 0], [40, 0], [60, 0]],
  'horizontal-saccades': [[-60, 0], [0, 0], [60, 0]],
  'vertical-saccades': [[0, -30], [0, 0], [0, 30]],
  'gaze-evoked': [[-52, 0], [52, 0], [0, -30], [0, 30], [0, 0]],
  'anti-saccade': [[52, 0], [-52, 0]],
};

/** @param {{id: string}} props */
function ExerciseIllustration({ id }) {
  const points = targets[id] || [];
  return <View style={styles.diagram} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={styles.art}>
      {id === 'okn' ? Array.from({ length: 7 }, (_, i) =>
        <View key={i} style={[styles.stripe, { left: 14 + i * 23 }]} />)
        : id === 'npc' ? [72, 46, 18].map(size =>
          <View key={size} style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]} />)
        : points.map(([x, y], i) => {
          const active = i === points.length - 1;
          const size = active ? 22 : id === 'smooth-pursuit' ? 4 + i : 12;
          return <View key={i} style={[styles.point, {
            width: size, height: size, borderRadius: size / 2, left: 88 + x - size / 2,
            top: 44 + y - size / 2, backgroundColor: active ? '#FFD477' : '#9CCECB',
          }]} />;
        })}
    </View>
  </View>;
}

export default function TestsScreen() {
  useLanguage();
  const [index, setIndex] = useState(0);
  const [sequence, setSequence] = useState(false);
  const [choose, setChoose] = useState(false);
  const test = exercises[index];
  const npc = test.id === 'npc';
  return <LearningScreen title={t("Kiểm tra")} subtitle={t("Chọn cách chạy")}>
    <View style={styles.tabs}>{[t('Từng bài'), t('Chuỗi 6 bài')].map((label, i) => {
      const selected = sequence === Boolean(i);
      return <Pressable key={i} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => { setSequence(Boolean(i)); setChoose(false); }}
        style={[styles.tab, selected && styles.active]}><Text style={[styles.tabText, selected && styles.selectedText]}>{label}</Text></Pressable>;
    })}</View>
    {sequence ? <View style={styles.card}>
      <Text style={styles.title}>{t('Chạy chuỗi 6 bài')}</Text>
      <Text style={learningStyles.body}>{t("Chọn hồ sơ và camera một lần, nghỉ giữa các bài, lưu từng lượt riêng.")}</Text>
      <Button onPress={() => router.push('/battery')}>{t('Chuẩn bị chuỗi')}</Button>
    </View> : choose ? <View style={styles.list}>
      <View style={styles.listHeader}>
        <Text accessibilityRole="header" style={learningStyles.section}>{t('Chọn bài kiểm tra')}</Text>
        <Pressable accessibilityRole="button" style={styles.link} onPress={() => setChoose(false)}>
          <Text style={styles.linkText}>{t('Quay lại')}</Text>
        </Pressable>
      </View>
      <View style={styles.sheet}>
        {exercises.map((item, i) => <View key={item.id} style={i > 0 ? styles.separator : undefined}>
          <ExerciseCard test={item} selected={i === index} onSelect={() => { setIndex(i); setChoose(false); }} />
        </View>)}
      </View>
    </View> : <>
      <View style={styles.card}>
        <View accessibilityLiveRegion="polite"><Text accessibilityRole="header" style={styles.title}>{test.name}</Text>
          <Text style={styles.translation}>{npc ? t('Đo hội tụ gần') : testInstructionTitle(test.id)}</Text></View>
        <ExerciseIllustration id={test.id} />
        <Text style={learningStyles.body}>{t(test.description)}</Text>
        <Text style={styles.duration}>{npc ? t('Camera hoặc thước') : t('{0} giây thực hiện', [testDurationMs(test.id) / 1000])}</Text>
        <Button onPress={() => router.push(npc ? '/npc' : { pathname: '/tests/[id]', params: { id: test.id } })}>{t('Chuẩn bị bài')}</Button>
      </View>
      <View style={styles.pager}>
        <Button secondary disabled={index === 0} onPress={() => setIndex(i => Math.max(0, i - 1))}>{t('Trước')}</Button>
        <Text style={styles.duration}>{index + 1} / {exercises.length}</Text>
        <Button secondary disabled={index === exercises.length - 1} onPress={() => setIndex(i => Math.min(exercises.length - 1, i + 1))}>{t('Sau')}</Button>
      </View>
      <Button secondary onPress={() => setChoose(true)}>{t('Xem cả 7 bài')}</Button>
    </>}
    <View style={styles.secondary}>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/eye-camera-test', params: { id: 'video-review' } })} style={({ pressed }) => [styles.link, pressed && styles.pressed]}><Text style={styles.linkText}>{t('Phân tích video đã quay')}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push('/demo')} style={({ pressed }) => [styles.link, pressed && styles.pressed]}><Text style={styles.linkText}>{t("Thử Demo trước")}</Text></Pressable>
    </View>
  </LearningScreen>;
}
const styles = StyleSheet.create({
  listHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sheet: { borderRadius: radius.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  list: { gap: 10, marginTop: 2 }, secondary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16, rowGap: 2 },
  link: { minHeight: minimumTouchSize, paddingVertical: 10, paddingHorizontal: 2, justifyContent: 'center', borderRadius: 6 }, linkText: { color: colors.muted, ...typography.label, fontWeight: '500' }, pressed: { opacity: 0.65 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: radius.control, backgroundColor: colors.tint },
  tab: { flex: 1, minHeight: 48, padding: 8, justifyContent: 'center', alignItems: 'center', borderRadius: 11 },
  active: { backgroundColor: colors.primary }, selectedText: { color: colors.surface },
  tabText: { fontSize: 17, fontWeight: '600', color: colors.text },
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  diagram: { height: 88, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: '#164B55' },
  art: { width: 176, height: 88, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  point: { position: 'absolute' },
  stripe: { position: 'absolute', top: 12, height: 64, width: 10, backgroundColor: '#E4F4EE', transform: [{ rotate: '12deg' }] },
  ring: { position: 'absolute', borderWidth: 3, borderColor: '#FFD477' },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  translation: { color: colors.primary, fontSize: 18, marginTop: 4 },
  duration: { color: colors.muted, fontSize: 16 }, pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
});
