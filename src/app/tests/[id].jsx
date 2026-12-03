import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { LearningScreen, learningStyles } from '../../features/guide/LearningUI';
import { testCatalog, isSupportedTest } from '../../features/tests/catalog';
import { StimulusPlayer } from '../../features/tests/StimulusPlayer';
import { testInstructionTitle } from '../../features/tests/testPresentation';
import { EyeTimingProbe, eyeTiming } from '../../features/tests/EyeTimingProbe';
import { testDurationMs } from '../../features/tests/testDuration';
import { spacing } from '../../constants/theme';
export default function TestDetailScreen() {
  useLanguage();
  const { id, cancelled } = useLocalSearchParams();
  const test = testCatalog.find((item) => item.id === id);
  const supported = test && isSupportedTest(test.id);
  const [showTiming, setShowTiming] = useState(false);
  const canMeasureTiming = Boolean(eyeTiming) && id === 'horizontal-saccades';
  return <LearningScreen title={test?.name || t("Không tìm thấy bài kiểm tra")} overview={supported ? t(test.description) : undefined} subtitle={supported ? testInstructionTitle(test.id) : t("Quay lại danh sách để chọn bài có thể chạy.")}>
    {supported ? <>
      {cancelled === '1' ? <Notice>{t('Lượt kiểm tra chưa lưu kết quả')}</Notice> : null}
      <View style={[learningStyles.card, { gap: spacing.sm }]}>
        <Text accessibilityRole="header" style={learningStyles.section}>{t('{0} giây thực hiện', [testDurationMs(test.id) / 1000])}</Text>
        <Text style={learningStyles.body}>{t('Khi đo mắt bằng camera, hãy nhìn lần lượt vào 5–7 điểm hiệu chỉnh trước khi chạy bài.')}</Text>
      </View>
      {canMeasureTiming && showTiming ? <EyeTimingProbe /> : <StimulusPlayer key={test.id} id={test.id} />}
      {canMeasureTiming ? <Button secondary onPress={() => setShowTiming(value => !value)}>{t(showTiming ? 'Trở lại bài kiểm tra' : 'Thử đồng bộ camera và chấm')}</Button> : null}
      <Button secondary onPress={() => router.push({ pathname: '/guide', params: { setup: '1' } })}>{t('Chuẩn bị trước khi đo')}</Button>
    </> : <Text style={learningStyles.body}>{test ? t("Bài này đang được phát triển, chưa thể chạy.") : t("Không tìm thấy bài kiểm tra này.")}</Text>}
  </LearningScreen>;
}
