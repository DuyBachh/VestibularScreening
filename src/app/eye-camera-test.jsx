import { Stack, useLocalSearchParams } from 'expo-router';
import { EyeCameraRun } from '../features/tests/EyeCameraRun';
import { isSupportedTest } from '../features/tests/catalog';
import { t } from '../features/language/language.js';
import { useLanguage } from '../features/language/LanguageProvider';

export default function EyeCameraTestScreen() {
  useLanguage();
  const { id, patientId } = useLocalSearchParams();
  const test = typeof id === 'string' && (id === 'video-review' || id === 'npc-assist' || isSupportedTest(id)) ? id : 'horizontal-saccades';
  return <>
    {test === 'video-review' ? <Stack.Screen options={{ title: t('Phân tích video đã quay') }} /> : null}
    {test === 'npc-assist' ? <Stack.Screen options={{ title: t('Camera hỗ trợ NPC') }} /> : null}
    <EyeCameraRun key={test} test={test} patientId={typeof patientId === 'string' && patientId ? patientId : null} />
  </>;
}
