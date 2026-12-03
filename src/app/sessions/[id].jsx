import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Text, StyleSheet } from 'react-native';
import { Screen } from '../../components/Screen';
import { Card } from '../../components/Card';
import { Field } from '../../components/Field';
import { Button } from '../../components/Button';
import { RouteButton } from '../../components/RouteButton';
import { useAuth } from '../../features/auth/AuthProvider';
import { sessionDatabase } from '../../services/sessionDatabase';
import { readSharedPatientSession } from '../../services/clinicPatients';
import { testName, sessionDate } from '../../features/tests/SessionHistoryScreen';
import { colors } from '../../constants/theme';
import { SessionReportActions } from '../../features/tests/SessionReportActions';
import { readEyeResult } from '../../features/tests/eyeResult.js';
import { EyeResultPlot } from '../../features/tests/EyeResultPlot';
import { EyeResultSummary } from '../../features/tests/EyeResultSummary';
import { formatNpcDistance, readNpcResult } from '../../features/tests/npcResult';

export default function SessionDetail() {
  const language = useLanguage();
  const params = useLocalSearchParams();
  const { id } = params;
  const clinicPatient = typeof params.clinicPatient === 'string' ? params.clinicPatient : '';
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const [data, setData] = useState(/** @type {{owner: string, clinicPatient: string, item: import('../../services/sessionRepository').SessionRecord} | null} */ (null));
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const requestSequence = useRef(0);
  const loadSession = useCallback(async () => {
    if (!owner || typeof id !== 'string') return;
    const token = ++requestSequence.current;
    setLoading(true); setError(''); setMessage('');
    try {
      const record = clinicPatient ? (await readSharedPatientSession(clinicPatient, id))?.session : await sessionDatabase.get(owner, id);
      if (token === requestSequence.current) {
        setData(record ? { owner, clinicPatient, item: record } : null);
        setNotes(record?.notes || '');
        if (!record) setError(t("Phiên không tồn tại hoặc hồ sơ đã chuyển vào thùng rác. Hãy kiểm tra thùng rác nếu muốn khôi phục."));
      }
    } catch { if (token === requestSequence.current) setError(t("Không đọc được phiên. Hãy thử lại.")); }
    finally { if (token === requestSequence.current) setLoading(false); }
  }, [owner, id, clinicPatient]);
  useFocusEffect(useCallback(() => {
    void loadSession();
    return () => { requestSequence.current++; };
  }, [loadSession]));
  const item = data && data.owner === owner && data.item.id === id && data.clinicPatient === clinicPatient ? data.item : null;
  const eyeResult = readEyeResult(item?.eye_result);
  const npc = item?.test_id === 'npc' ? readNpcResult(item.npc_result) : null;
  async function saveNotes() {
    if (!owner || typeof id !== 'string' || saving || clinicPatient) return;
    setSaving(true); setError(''); setMessage('');
    try {
      await sessionDatabase.updateNotes(owner, id, notes);
      setData((current) => current && current.owner === owner && current.item.id === id ? { ...current, item: { ...current.item, notes: notes.trim() } } : current);
      setMessage(t("Đã lưu ghi chú."));
    }
    catch { setError(t("Không lưu được ghi chú. Kiểm tra phiên còn tồn tại rồi thử lại.")); }
    finally { setSaving(false); }
  }
  return <Screen title={t("Chi tiết lượt kiểm tra")} subtitle={t("Thông tin mô phỏng học tập, không phải kết quả chẩn đoán.")}>
    {loading ? <Text style={styles.body}>{t("Đang tải…")}</Text> : item ? <>
      <Card title={testName(item.test_id)}>{item.patient_name || t("Không gắn hồ sơ")}{item.patient_code ? ` · ${item.patient_code}` : ''}{'\n'}
        {npc ? sessionDate(item.ended_at) : `${item.status === 'completed' ? t("Hoàn tất bài mô phỏng") : t("Đã hủy")} · ${Math.round(item.elapsed_ms / 1000)}${t(" giây thực hiện")}\n${t("Bắt đầu: ")}${sessionDate(item.started_at)}\n${t("Kết thúc: ")}${sessionDate(item.ended_at)}`}
      </Card>
      {npc ? <Card title={t(npc.source === 'camera' ? 'Khoảng cách ước tính bằng camera' : 'Kết quả ghi bằng thước')}>{t('Mất hội tụ: {0} cm', [formatNpcDistance(npc.near, language)])}{'\n'}{t('Hồi phục: {0} cm', [formatNpcDistance(npc.recovery, language)])}</Card> : eyeResult ? <EyeResultSummary result={eyeResult} test={item.test_id} /> : <Card title="Camera">{item.camera_status === 'not_used' ? t("Không ghi video trong lượt này.") : item.camera_status === 'error' ? t("Có lỗi ghi/xóa camera. Không coi là ghi hình thành công.") : t("Đã ghi và xóa {0} đoạn video tạm.", [item.deleted_segments])}{'\n'}{t("Lịch sử không chứa video, dữ liệu đồng tử hoặc chỉ số mắt.")}</Card>}
      {!eyeResult && item.pause_count != null ? <Card title={t('Số lần tạm dừng')}>{item.pause_count.toString()}</Card> : null}
      {eyeResult ? <EyeResultPlot trace={eyeResult.trace} durationMs={item.elapsed_ms} /> : null}
      {clinicPatient ? <Card title={t("Ghi chú phiên")}>{item.notes || '—'}</Card> : <>
        <Field label={t("Ghi chú phiên")} value={notes} onChangeText={(value) => { setNotes(value); setMessage(''); }} maxLength={1000} multiline style={{ minHeight: 120 }} onActivity={auth.recordActivity} />
        <Button onPress={saveNotes} loading={saving}>{t("Lưu ghi chú")}</Button>
      </>}
      {message ? <Text style={styles.body}>{message}</Text> : null}
      {owner && item.status === 'completed' ? <SessionReportActions key={`${owner}:${clinicPatient}:${item.id}`} ownerId={owner} sessionId={item.id} clinicPatient={clinicPatient} notesDirty={!clinicPatient && notes.trim() !== item.notes.trim()} saving={saving} /> : null}
      {item.patient_id && !clinicPatient ? <RouteButton href={{ pathname: '/patient-history/[id]', params: { id: item.patient_id } }}>{t("Các lượt của bệnh nhân này")}</RouteButton> : null}
    </> : null}
    {error ? <><Text style={styles.error}>{error}</Text><Button secondary onPress={() => { void loadSession(); }}>{t("Tải lại phiên")}</Button></> : null}
  </Screen>;
}
const styles = StyleSheet.create({ body: { color: colors.muted, fontSize: 17, lineHeight: 25 }, error: { color: colors.danger, fontSize: 17, lineHeight: 25 } });
