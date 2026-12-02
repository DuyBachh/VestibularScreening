import { useState } from 'react';
import { Text } from 'react-native';
import { useAuth } from '../features/auth/AuthProvider';
import { LearningScreen, learningStyles } from '../features/guide/LearningUI';
import { useLanguage } from '../features/language/LanguageProvider';
import { t } from '../features/language/language.js';
import { useReferenceGroup } from '../features/tests/useReferenceGroup';
import { compareWithReference, referenceGroups } from '../features/tests/referenceRanges';
import { ReferenceAssessment } from '../features/tests/ReferenceAssessment';
import { Button } from '../components/Button';
import { Notice } from '../components/Notice';

export default function ReferenceGroupsScreen() {
  const language = useLanguage();
  const auth = useAuth();
  const { group, select } = useReferenceGroup(auth.session?.user.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demoRange, setDemoRange] = useState(0);
  const samples = [{ min: 0.7, max: 0.9 }, { min: 0.85, max: 1, warningMin: 0.75 }, { min: 0.9, max: 1.1 }];
  const range = { ...samples[demoRange], test: 'smooth-pursuit', metric: 'pursuitGain', unit: '' };
  const demoStatus = compareWithReference(0.8, range);
  /** @param {string} id */
  async function save(id) {
    setBusy(true);
    setError('');
    try { await select(id); }
    catch { setError(t('Chưa lưu được nhóm tham chiếu.')); }
    finally { setBusy(false); }
  }
  return <LearningScreen title={t('Nhóm tham chiếu')} subtitle={t('Nhóm đã chọn được tự động áp dụng khi mở kết quả đo có khoảng tham chiếu tương ứng.')}>
    {referenceGroups.length ? <>
      <Text style={learningStyles.body}>{group?.name ?? t('Chưa chọn nhóm tham chiếu.')}</Text>
      {referenceGroups.map(option => <Button key={option.id} secondary={group?.id !== option.id} disabled={busy || group?.id === option.id} onPress={() => { void save(option.id); }}>
        {option.id === 'adult-western' ? t('{0} · Mặc định', [option.name]) : option.name}
      </Button>)}
      {group ? <>
        <Text selectable style={learningStyles.body}>{group.source}</Text>
        <Button secondary disabled={busy} onPress={() => { void save(''); }}>{t('Tắt đối chiếu tham chiếu')}</Button>
      </> : null}
      <Notice error>{error}</Notice>
    </> : <Text style={learningStyles.body}>{t('Chưa cấu hình bộ chuẩn Adult Western cho kết quả đo. Bạn có thể thử ba mẫu bên dưới.')}</Text>}
    <Text accessibilityRole="header" style={learningStyles.section}>{t('Thử đối chiếu bằng dữ liệu mẫu')}</Text>
    <Text style={learningStyles.body}>{t('Mẫu mô phỏng để kiểm tra giao diện. Chỉ hiển thị ở màn này và không lưu vào hồ sơ hoặc PDF.')}</Text>
    <Button secondary={demoRange !== 0} onPress={() => setDemoRange(0)}>{t('Khoảng mẫu A')}</Button>
    <Button secondary={demoRange !== 1} onPress={() => setDemoRange(1)}>{t('Khoảng mẫu B')}</Button>
    <Button secondary={demoRange !== 2} onPress={() => setDemoRange(2)}>{t('Khoảng mẫu C')}</Button>
    <Text style={learningStyles.body}>Smooth Pursuit · Gain 0.80 · {range.min.toFixed(2)}–{range.max.toFixed(2)}</Text>
    {range.warningMin !== undefined ? <Text style={learningStyles.body}>{t('Cận ngưỡng dưới từ {0}', [range.warningMin.toFixed(2)])}</Text> : null}
    <ReferenceAssessment status={demoStatus} language={language} />
  </LearningScreen>;
}
