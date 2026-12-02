import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { LearningScreen, learningStyles } from '../../features/guide/LearningUI';
import { testCatalog, isSupportedTest } from '../../features/tests/catalog';
import { StimulusPlayer } from '../../features/tests/StimulusPlayer';
import { testPresentation } from '../../features/tests/testPresentation';
import { EyeTimingProbe, eyeTiming } from '../../features/tests/EyeTimingProbe';
export default function TestDetailScreen() {
  useLanguage();
  const { id } = useLocalSearchParams();
  const test = testCatalog.find((item) => item.id === id);
  const supported = test && isSupportedTest(test.id);
  const [showTiming, setShowTiming] = useState(false);
  const canMeasureTiming = Boolean(eyeTiming) && id === 'horizontal-saccades';
  return <LearningScreen title={test?.name || t("Không tìm thấy bài kiểm tra")} overview={supported ? t(test.description) : undefined} subtitle={supported ? testPresentation(test.id).title : t("Quay lại danh sách để chọn bài có thể chạy.")}>
    {supported ? <>
      {canMeasureTiming ? <Button secondary onPress={() => setShowTiming(value => !value)}>{t(showTiming ? 'Trở lại bài kiểm tra' : 'Thử đồng bộ camera và chấm')}</Button> : null}
      {canMeasureTiming && showTiming ? <EyeTimingProbe /> : <StimulusPlayer key={test.id} id={test.id} />}
      <Button secondary onPress={() => router.push({ pathname: '/guide', params: { setup: '1' } })}>{t('Chuẩn bị trước khi đo')}</Button>
    </> : <Text style={learningStyles.body}>{test ? t("Bài này đang được phát triển, chưa thể chạy.") : t("Không tìm thấy bài kiểm tra này.")}</Text>}
  </LearningScreen>;
}
