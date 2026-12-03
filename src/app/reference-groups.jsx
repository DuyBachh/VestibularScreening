import { useState } from 'react';
import { Text } from 'react-native';
import { useAuth } from '../features/auth/AuthProvider';
import { LearningScreen, learningStyles } from '../features/guide/LearningUI';
import { useLanguage } from '../features/language/LanguageProvider';
import { t } from '../features/language/language.js';
import { useReferenceGroup } from '../features/tests/useReferenceGroup';
import { referenceGroups } from '../features/tests/referenceRanges';
import { Button } from '../components/Button';
import { Notice } from '../components/Notice';

export default function ReferenceGroupsScreen() {
  useLanguage();
  const auth = useAuth();
  const { group, select } = useReferenceGroup(auth.session?.user.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** @param {string} id */
  async function save(id) {
    setBusy(true);
    setError('');
    try { await select(id); }
    catch { setError(t('Chưa lưu được nhóm tham chiếu.')); }
    finally { setBusy(false); }
  }
  return <LearningScreen title={t('Nhóm tham chiếu')} subtitle={t('Dùng khoảng tham chiếu của nhóm dân số để đối chiếu các chỉ số đo.')}>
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
    </> : <>
      <Text accessibilityRole="header" style={learningStyles.section}>{t('{0} · Mặc định', ['Adult Western'])}</Text>
      <Text style={learningStyles.body}>{t('Chưa đủ dữ liệu tham chiếu')}</Text>
    </>}
  </LearningScreen>;
}
