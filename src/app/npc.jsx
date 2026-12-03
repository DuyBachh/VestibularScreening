import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Keyboard, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { Notice } from '../components/Notice';
import { LearningScreen, learningStyles } from '../features/guide/LearningUI';
import { useLanguage } from '../features/language/LanguageProvider';
import { t } from '../features/language/language.js';
import { useAuth } from '../features/auth/AuthProvider';
import { PatientPicker } from '../features/tests/PatientPicker';
import { formatNpcDistance, readNpcResult } from '../features/tests/npcResult.js';
import { makeSessionId } from '../features/tests/sessionData';
import { sessionDatabase } from '../services/sessionDatabase';

/** @param {string} input */
function distance(input) {
  const text = input.trim();
  return /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN;
}

export default function NpcScreen() {
  const language = useLanguage();
  const { cameraReading } = useLocalSearchParams();
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const [manual, setManual] = useState(false);
  const [near, setNear] = useState('');
  const [recovery, setRecovery] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(/** @type {import('../features/tests/npcResult.js').NpcResult|null} */ (null));
  const [patient, setPatient] = useState(/** @type {import('../services/patientDatabase').PatientRecord|null} */ (null));
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const session = useRef('');
  const savingLock = useRef(false);
  const activeOwner = useRef(/** @type {string|undefined} */ (undefined));
  useFocusEffect(useCallback(() => {
    activeOwner.current = auth.endingSession ? undefined : owner;
    return () => { activeOwner.current = undefined; };
  }, [auth.endingSession, owner]));
  useFocusEffect(useCallback(() => {
    if (typeof cameraReading !== 'string' || !cameraReading) return;
    const reading = readNpcResult(cameraReading);
    router.setParams({ cameraReading: '' });
    if (reading?.source !== 'camera') return;
    session.current = makeSessionId();
    setNear(String(reading.near));
    setRecovery(String(reading.recovery));
    setError('');
    setResult(reading);
  }, [cameraReading]));

  function summarize() {
    Keyboard.dismiss();
    if (result?.source === 'camera') return;
    const breakDistance = distance(near);
    const recoveryDistance = distance(recovery);
    if (![breakDistance, recoveryDistance].every(value => Number.isFinite(value) && value > 0)) {
      setError(t('Nhập cả hai khoảng cách lớn hơn 0 cm.'));
      return;
    }
    if (recoveryDistance < breakDistance) {
      setError(t('Khoảng cách hồi phục nhỏ hơn điểm mất hội tụ. Hãy kiểm tra lại hai số đo.'));
      return;
    }
    setError('');
    session.current = makeSessionId();
    setResult(readNpcResult({ near: breakDistance, recovery: recoveryDistance }));
  }

  async function save() {
    if (!owner || !result || savingLock.current || auth.endingSession) return;
    const id = session.current;
    const measuredAt = new Date().toISOString();
    savingLock.current = true;
    setSaving(true);
    setError('');
    try {
      await sessionDatabase.save(owner, {
        id, patientId: patient?.id ?? null, testId: 'npc', startedAt: measuredAt, endedAt: measuredAt,
        elapsedMs: 0, status: 'completed', cameraStatus: 'not_used', deletedSegments: 0, npcResult: result,
      }, '');
      if (activeOwner.current === owner) router.replace({ pathname: '/sessions/[id]', params: { id } });
    } catch {
      setError(t('Không lưu được phiên. Hãy thử lại.'));
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }

  return <LearningScreen title="Near Point of Convergence" subtitle={t('Đo hội tụ gần')} overview={t('Đưa mục tiêu lại gần rồi ra xa để ghi hai khoảng cách.')}>
    <View style={learningStyles.card}>
      <Text accessibilityRole="header" style={learningStyles.section}>{t('Đo bằng camera trước')}</Text>
      <Text style={learningStyles.heroSubtitle}>{t('Hiệu chỉnh trước khi đo')}</Text>
      <Text style={learningStyles.body}>{t('Mở camera, bật Ước tính cm bằng camera và dùng thước đặt màn hình cách sống mũi 30 cm. Nhìn chấm, giữ máy yên rồi bấm Chốt mốc 30 cm.')}</Text>
      <Text style={learningStyles.heroSubtitle}>{t('Cách ghi hai điểm')}</Text>
      <Text style={learningStyles.body}>{t('Di chuyển điện thoại chậm về phía mũi, giữ chấm ở giữa hai mắt. Sau khi ghi mất hội tụ, từ từ đưa máy ra xa để ghi hồi phục. Dừng nếu khó chịu.')}</Text>
      <Text style={learningStyles.body}>{t('Kiểm tra hai giá trị trước khi lưu. Nếu camera không ghi được mốc, dùng nút xác nhận hoặc ghi bằng thước.')}</Text>
      <Button disabled={saving} onPress={() => router.push({ pathname: '/eye-camera-test', params: { id: 'npc-assist' } })}>
        {t('Mở camera hỗ trợ NPC')}
      </Button>
      <Button secondary disabled={saving} onPress={() => setManual(!manual)}>{t(manual ? 'Thu gọn' : 'Đo bằng thước')}</Button>
    </View>
    {manual ? <View style={learningStyles.card}>
      <Text accessibilityRole="header" style={learningStyles.section}>{t('Cách ghi hai điểm')}</Text>
      <Text style={learningStyles.body}>{t('Dùng một mục tiêu nhỏ và thước. Đo cả hai khoảng cách từ cùng một mốc ở sống mũi đến mục tiêu.')}</Text>
      <Text style={learningStyles.body}>{t('Đưa mục tiêu từ từ lại gần. Ghi điểm mất hội tụ khi người được đo báo nhìn thành hai hình.')}</Text>
      <Text style={learningStyles.body}>{t('Đưa mục tiêu từ từ ra xa. Ghi điểm hồi phục khi người được đo báo nhìn lại thành một hình. Dừng nếu thấy khó chịu.')}</Text>

    <Field label={t('Điểm mất hội tụ (cm)')} value={near} onChangeText={value => { setNear(value); setError(''); setResult(null); }} keyboardType="decimal-pad" maxLength={8} editable={!saving} />
    <Field label={t('Điểm hồi phục (cm)')} value={recovery} onChangeText={value => { setRecovery(value); setError(''); setResult(null); }} keyboardType="decimal-pad" maxLength={8} editable={!saving} />
    <Button disabled={saving} onPress={summarize}>{t('Xem số đo NPC')}</Button></View> : null}
    <Notice error>{error}</Notice>
    {result ? <View accessibilityLiveRegion="polite" style={learningStyles.card}>
      <Text accessibilityRole="header" style={learningStyles.section}>{t(result.source === 'camera' ? 'Khoảng cách ước tính bằng camera' : 'Kết quả ghi bằng thước')}</Text>
      <Text style={learningStyles.body}>{t('Mất hội tụ: {0} cm', [formatNpcDistance(result.near, language)])}</Text>
      <Text style={learningStyles.body}>{t('Hồi phục: {0} cm', [formatNpcDistance(result.recovery, language)])}</Text>
      {owner ? <>
        <Text style={learningStyles.body}>{patient?.name || t('Không gắn hồ sơ')}</Text>
        <Button secondary disabled={saving} onPress={() => setPicker(true)}>{t('Chọn bệnh nhân')}</Button>
        <Button loading={saving} onPress={() => { void save(); }}>{t('Lưu vào lịch sử')}</Button>
        {picker ? <PatientPicker ownerId={owner} onClose={() => setPicker(false)} onSelect={selected => {
          setPatient(selected);
          setPicker(false);
        }} /> : null}
      </> : <Text style={learningStyles.body}>{t('Cần đăng nhập để lưu kết quả vào Lịch sử.')}</Text>}
    </View> : null}
  </LearningScreen>;
}
