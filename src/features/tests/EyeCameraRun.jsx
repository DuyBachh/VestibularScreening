import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, usePreventRemove } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import { WebView } from 'react-native-webview';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { colors } from '../../constants/theme';
import { useLanguage } from '../language/LanguageProvider';
import { t } from '../language/language.js';
import { useAuth } from '../auth/AuthProvider';
import { sessionDatabase } from '../../services/sessionDatabase';
import { activityDatabase } from '../../services/activityDatabase';
import { makeSessionId } from './sessionData';
import { testDurationMs } from './testDuration.js';
import { eyeRetakeReason, readEyeResult } from './eyeResult.js';
import { modelName } from 'expo-device';
import { DeviceMotion } from 'expo-sensors';
import { Screen } from '../../components/Screen';
import { EyeResultSummary } from './EyeResultSummary';
import { EyeResultPlot } from './EyeResultPlot';
import { PatientPicker } from './PatientPicker';
import { eyeCameraUrl, isEyeCameraPage } from './eyeCameraUrl.js';
import { downloadOfflineCamera, getOfflineCamera, installEmbeddedOfflineCamera } from './eyeCameraOffline';
import { createPhoneMotionFilter } from './phoneMotion';
import { readNpcResult } from './npcResult.js';

const CameraWebView = /** @type {typeof WebView<object>} */ (WebView);

/** @param {{test: string, patientId: string|null, battery?: {label: string, last: boolean, ref?: {batteryId: string, ordinal: number}, onExit: () => void, onFinish: (result: import('./batteryFlow').BatteryResult, end: boolean) => Promise<void>}}} props */
export function EyeCameraRun({ test, patientId, battery }) {
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  const initialOwner = useRef(owner);
  const language = useLanguage();
  const view = useRef(/** @type {WebView<object>|null} */ (null));
  const [focused, setFocused] = useState(false);
  const [motionOn, setMotionOn] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [offlineFile, setOfflineFile] = useState(() => Platform.OS === 'ios' ? getOfflineCamera() : null);
  const [useOffline, setUseOffline] = useState(false);
  const [preparingOffline, setPreparingOffline] = useState(false);
  const [offlineMessage, setOfflineMessage] = useState('');
  const completed = useRef(/** @type {import('./sessionData').SessionDraft|null} */ (null));
  const [result, setResult] = useState(/** @type {import('./eyeResult').EyeResult|null} */ (null));
  const [resultDuration, setResultDuration] = useState(() => testDurationMs(test));
  const [saveStatus, setSaveStatus] = useState('');
  const [notes, setNotes] = useState('');
  const [patientName, setPatientName] = useState('');
  const [pickingPatient, setPickingPatient] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const saving = useRef(false);
  const finishing = useRef(false);
  const [finishState, setFinishState] = useState('');
  const runOpened = useRef(0);
  const activeRun = useRef(/** @type {{id: string, startedAt: string, owner?: string}|null} */ (null));
  const auditOwner = useRef(owner);
  const videoReview = test === 'video-review';
  const npcAssist = test === 'npc-assist';
  useLayoutEffect(() => {
    auditOwner.current = auth.endingSession ? undefined : owner;
  }, [auth.endingSession, owner]);
  const onlineUri = eyeCameraUrl(process.env.EXPO_PUBLIC_EYE_CAMERA_URL ?? '', language, test, attempt);
  const offlineUri = offlineFile ? new URL(offlineFile.uri) : null;
  if (offlineUri) {
    offlineUri.searchParams.set('lang', language);
    offlineUri.searchParams.set('test', test);
    if (attempt) offlineUri.searchParams.set('retry', String(attempt));
  }
  const local = !!offlineUri && (useOffline || !onlineUri);
  const uri = local ? offlineUri.href : onlineUri;
  useEffect(() => {
    if (Platform.OS !== 'ios' || isRunningInExpoGo()) return;
    let active = true;
    installEmbeddedOfflineCamera().then(file => {
      if (active && file) setOfflineFile(file);
    }).catch(error => {
      console.warn('Unable to prepare the bundled offline camera.', error);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!focused || !motionOn || videoReview || Platform.OS === 'web') return;
    let active = true;
    /** @type {{remove: () => void}|undefined} */
    let subscription;
    const filter = createPhoneMotionFilter();
    async function startMotion() {
      if (!await DeviceMotion.isAvailableAsync() || !active) return;
      let permission = await DeviceMotion.getPermissionsAsync();
      if (active && permission.status === 'undetermined' && permission.canAskAgain) {
        permission = await DeviceMotion.requestPermissionsAsync();
      }
      if (!active || !permission.granted) return;
      DeviceMotion.setUpdateInterval(125);
      subscription = DeviceMotion.addListener(sample => {
        if (!active) return;
        const moving = filter(sample);
        view.current?.injectJavaScript(`window.updatePhoneMotion?.(${JSON.stringify(moving)}); true;`);
      });
    }
    void startMotion().catch(() => { /* Face tracking still works without the optional sensor. */ });
    return () => { active = false; subscription?.remove(); };
  }, [focused, motionOn, uri, videoReview]);

  async function prepareOffline() {
    if (!onlineUri || preparingOffline) return;
    setPreparingOffline(true);
    setOfflineMessage('');
    try {
      setOfflineFile(await downloadOfflineCamera(onlineUri));
    } catch {
      setOfflineMessage(t('Không tải được gói đo mắt ngoại tuyến. Hãy kiểm tra mạng rồi thử lại.'));
    } finally {
      setPreparingOffline(false);
    }
  }

  /** @param {boolean} offline */
  function switchCamera(offline) {
    if (activeRun.current || completed.current) return;
    view.current?.injectJavaScript('window.stopEyeTracking?.(); true;');
    setMotionOn(false);
    runOpened.current = Date.now();
    setUseOffline(offline);
    setLoadFailed(false);
  }

  const cancelActiveRun = useCallback(() => {
    const run = activeRun.current;
    activeRun.current = null;
    if (run?.owner) void activityDatabase.appendCameraRun(run.owner, 'run_cancelled', run,
      () => auditOwner.current === run.owner).catch(() => {});
  }, []);

  async function saveResult() {
    if (saveStatus === 'saved') return true;
    if (saving.current || !completed.current || !owner || initialOwner.current !== owner || auth.endingSession) return false;
    saving.current = true;
    setSaveStatus('saving');
    try {
      await sessionDatabase.save(owner, completed.current, notes, battery?.ref);
      setSaveStatus('saved');
      return true;
    } catch {
      setSaveStatus('failed');
      return false;
    } finally { saving.current = false; }
  }

  /** @param {import('react-native-webview').WebViewMessageEvent} event @param {number} end */
  function receiveResult(event, end) {
    if (!uri || !isEyeCameraPage(event.nativeEvent.url, uri)) return;
    const data = event.nativeEvent.data;
    if (data.length > 4096) return;
    try {
      const payload = JSON.parse(data);
      if (payload?.test !== test) return;
      if (payload.type === 'eye-camera-active' || payload.type === 'eye-camera-inactive') {
        if (!videoReview) setMotionOn(payload.type === 'eye-camera-active');
        return;
      }
      if (npcAssist) {
        if (focused && payload.type === 'npc-assist-result') {
          const reading = readNpcResult({ ...payload.result, source: 'camera' });
          if (reading) router.dismissTo({ pathname: '/npc', params: { cameraReading: JSON.stringify(reading) } });
        }
        if (focused && payload.type === 'npc-assist-closed') {
          if (router.canGoBack()) router.back();
          else router.replace('/npc');
        }
        return;
      }
      if (payload.type === 'eye-replay-closed') {
        if (completed.current?.eyeResult) setResult(completed.current.eyeResult);
        return;
      }
      if (completed.current) return;
      if (payload.type === 'eye-run-started') {
        if (activeRun.current) return;
        const run = { id: makeSessionId(), startedAt: new Date(end).toISOString(), owner: owner === initialOwner.current ? owner : undefined };
        activeRun.current = run;
        if (run.owner) void activityDatabase.appendCameraRun(run.owner, 'run_started', run,
          () => auditOwner.current === run.owner).catch(() => {});
        return;
      }
      if (payload.type === 'eye-run-cancelled') {
        cancelActiveRun();
        return;
      }
      const eyeResult = readEyeResult(payload);
      const duration = videoReview ? payload.durationMs : testDurationMs(test);
      if (payload?.type !== 'eye-result' || payload.test !== test || !eyeResult || !runOpened.current ||
          !Number.isSafeInteger(duration) || duration < 1000 || duration > 60000 ||
          (videoReview ? !eyeResult.valid : end - runOpened.current + 1000 < duration)) return;
      if (!['horizontal-saccades', 'vertical-saccades', 'anti-saccade'].includes(test) && eyeResult.cues !== 0) return;
      if (eyeResult.trace?.some(([bin]) => bin * 500 >= duration)) return;
      const run = activeRun.current;
      if (!videoReview && run && end - Date.parse(run.startedAt) + 1000 < duration) return;
      activeRun.current = null;
      setMotionOn(false);
      const pauseCount = eyeResult.metrics?.pauseCount;
      completed.current = {
        id: run?.id ?? makeSessionId(), testId: test, patientId,
        startedAt: run?.startedAt ?? new Date(runOpened.current).toISOString(), endedAt: new Date(end).toISOString(),
        elapsedMs: duration, plannedMs: duration, deviceModel: videoReview ? '' : modelName ?? '', status: 'completed',
        cameraStatus: 'not_used', deletedSegments: 0, eyeResult,
        pauseCount: !videoReview && typeof pauseCount === 'number' && Number.isSafeInteger(pauseCount) && pauseCount >= 0
          ? pauseCount : undefined,
      };
      setResultDuration(duration);
      if (videoReview || payload.replay !== true) setResult(eyeResult);
      setSaveStatus(owner && initialOwner.current === owner ? 'ready' : 'unavailable');
    } catch { /* Ignore invalid WebView messages. */ }
  }

  useFocusEffect(useCallback(() => {
    const stop = () => { cancelActiveRun(); view.current?.injectJavaScript('window.stopEyeTracking?.(); true;'); };
    if (!completed.current) runOpened.current = Date.now();
    setFocused(true);
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'background') return;
      setMotionOn(false);
      stop();
      if (completed.current?.eyeResult) setResult(completed.current.eyeResult);
    });
    return () => { stop(); appState.remove(); setMotionOn(false); setFocused(false); };
  }, [cancelActiveRun]));

  const unsaved = ['ready', 'failed'].includes(saveStatus);
  const busy = saveStatus === 'saving' || finishState === 'saving';
  /** @param {() => void} discard */
  function confirmDiscard(discard) {
    Alert.alert(t('Bỏ kết quả chưa lưu?'), t('Kết quả đo và ghi chú của lượt này sẽ bị bỏ.'), [
      { text: t('Ở lại'), style: 'cancel' },
      { text: t('Bỏ kết quả'), style: 'destructive', onPress: discard },
    ]);
  }
  usePreventRemove(!battery && !leaving && !auth.endingSession && (unsaved || busy), ({ repeat }) => {
    if (busy) return;
    confirmDiscard(() => { setLeaving(true); repeat(); });
  });

  async function finishBattery(end = false) {
    const draft = completed.current;
    if (!battery || !draft || finishing.current) return;
    finishing.current = true;
    setFinishState('saving');
    try {
      const skipped = saveStatus === 'unavailable';
      if (!skipped && !(await saveResult())) { setFinishState(''); return; }
      await battery.onFinish({ testId: test, sessionId: draft.id, status: 'completed', elapsedMs: draft.elapsedMs,
        plannedMs: draft.plannedMs, saved: !skipped, cameraError: false }, end);
    } catch { setFinishState('failed'); }
    finally { finishing.current = false; }
  }

  function retryMeasurement() {
    if (busy || (battery && saveStatus === 'saved')) return;
    const restart = () => {
      completed.current = null;
      runOpened.current = Date.now();
      setSaveStatus('');
      setFinishState('');
      setNotes('');
      setPatientName('');
      setResult(null);
    };
    if (unsaved) confirmDiscard(restart);
    else restart();
  }

  const retakeReason = result && !videoReview ? eyeRetakeReason(result, test) : null;
  const canRetake = !battery || saveStatus !== 'saved';

  if (result) return <Screen title={t(videoReview ? 'Kết quả phân tích video' : 'Kết quả theo dõi mắt')} subtitle={battery?.label}>
    {test === 'anti-saccade' ? <Text style={styles.retakeText}>{t('Độ trễ sửa sai tính từ lần nhìn nhầm về phía chấm đến khi mắt chuyển sang phía đối diện. Cần ghi đủ cả hai chuyển động để tính chỉ số.')}</Text> : null}
    {retakeReason && canRetake ? <View style={styles.retake}>
      <Text accessibilityRole="header" style={styles.retakeTitle}>{t('Nên đo lại bài này')}</Text>
      <Text style={styles.retakeText}>{retakeReason === 'tracking'
        ? t('Tỷ lệ khung theo dõi hợp lệ dưới 70% hoặc chưa có mẫu. Cố định điện thoại, chiếu sáng đều và căn mắt vào khung.')
        : t('Chưa có đủ ba lượt đổi mục tiêu hợp lệ. Giữ đầu yên và làm theo hướng dẫn nhìn của bài khi chấm đổi vị trí.')}</Text>
      <Button disabled={busy} onPress={retryMeasurement}>{t('Đo lại bài này')}</Button>
    </View> : null}
    <EyeResultSummary result={result} test={test} hasRetakeBanner={!!retakeReason && canRetake} />
    {videoReview && owner && unsaved ? <>
      <Text style={styles.text}>{patientName || t('Không gắn hồ sơ')}</Text>
      <Button secondary disabled={busy} onPress={() => setPickingPatient(true)}>{t('Chọn bệnh nhân')}</Button>
      {pickingPatient ? <PatientPicker ownerId={owner} onClose={() => setPickingPatient(false)} onSelect={patient => {
        if (completed.current) completed.current.patientId = patient?.id ?? null;
        setPatientName(patient?.name ?? '');
        setPickingPatient(false);
      }} /> : null}
    </> : null}
    {saveStatus !== 'unavailable' && (saveStatus !== 'saved' || notes.trim()) ? <Field
      label={t('Ghi chú cho lượt này (không bắt buộc)')} value={notes} onChangeText={setNotes}
      editable={!busy && saveStatus !== 'saved'} multiline maxLength={1000} textAlignVertical="top"
      onActivity={auth.recordActivity} style={styles.notes} /> : null}
    {!battery && saveStatus === 'saved' ? <Button onPress={() => {
      const sessionId = completed.current?.id;
      if (sessionId) router.replace({ pathname: '/sessions/[id]', params: { id: sessionId } });
    }}>{t('Đã lưu · Xem kết quả trong Lịch sử')}</Button> : null}
    {saveStatus === 'saving' ? <Text style={styles.text}>{t('Đang lưu vào Lịch sử…')}</Text> : null}
    {saveStatus === 'failed' ? <Text accessibilityRole="alert" style={styles.text}>{t('Chưa lưu được · Thử lưu lại')}</Text> : null}
    {!battery && unsaved ? <Button onPress={() => { void saveResult(); }}>{t('Lưu vào lịch sử')}</Button> : null}
    {saveStatus === 'unavailable' ? <Text style={styles.text}>{t('Cần đăng nhập để lưu kết quả vào Lịch sử.')}</Text> : null}
    {battery ? <>
      {saveStatus === 'saved' ? <Text style={styles.text}>{t('Đã lưu vào lịch sử')}</Text> : null}
      {finishState === 'failed' ? <Text accessibilityRole="alert" style={styles.text}>{t('Chưa lưu được tiến độ chuỗi. Hãy thử lại.')}</Text> : null}
      <Button loading={busy} onPress={() => { void finishBattery(); }}>
        {unsaved ? battery.last ? t('Lưu và xem tổng hợp') : t('Lưu và tiếp tục chuỗi') : battery.last ? t('Xem tổng hợp') : t('Tiếp tục chuỗi')}
      </Button>
      {!battery.last ? <Button secondary disabled={busy} onPress={() => { void finishBattery(true); }}>{unsaved ? t('Lưu và kết thúc chuỗi') : t('Kết thúc chuỗi')}</Button> : null}
    </> : null}
    {canRetake && !retakeReason ? <Button secondary disabled={busy} onPress={retryMeasurement}>{t(videoReview ? 'Phân tích video khác' : 'Đo lại bài này')}</Button> : null}
    <EyeResultPlot trace={result.trace} durationMs={resultDuration} />
  </Screen>;
  const offlineControls = Platform.OS === 'ios' ? <>
    {offlineMessage ? <Text accessibilityRole="alert" style={styles.text}>{offlineMessage}</Text> : null}
    {local ? (onlineUri ? <Button secondary onPress={() => switchCamera(false)}>{t('Dùng camera trực tuyến')}</Button> : null)
      : offlineFile ? <Button secondary onPress={() => switchCamera(true)}>{t('Mở đo mắt ngoại tuyến')}</Button>
      : onlineUri ? <Button secondary loading={preparingOffline} onPress={() => { void prepareOffline(); }}>{t('Tải gói đo mắt ngoại tuyến')}</Button> : null}
  </> : null;

  if (!uri || loadFailed) return <View style={styles.message}>
    <Text accessibilityRole="alert" style={styles.text}>{t(local
      ? 'Không mở được gói đo mắt ngoại tuyến.'
      : 'Chưa mở được camera đo mắt. Hãy thử lại hoặc dùng chế độ ngoại tuyến nếu đã tải gói.')}</Text>
    {uri && loadFailed ? <Button onPress={() => {
      setAttempt(value => value + 1);
      setLoadFailed(false);
    }}>{t('Thử tải lại')}</Button> : null}
    {offlineControls}
    {battery ? <Button secondary onPress={battery.onExit}>{t('Về thiết lập bài')}</Button> : null}
  </View>;

  return focused ? <View style={styles.web}>
    {!motionOn && !npcAssist && !videoReview ? <Text style={styles.duration}>{t("{0} giây thực hiện", [testDurationMs(test) / 1000])}</Text> : null}
    <CameraWebView key={uri} ref={view} source={{ uri }} style={styles.web}
    originWhitelist={['*']}
    renderError={() => <></>}
    onShouldStartLoadWithRequest={request => isEyeCameraPage(request.url, uri)}
    onError={() => {
      setMotionOn(false);
      cancelActiveRun();
      if (completed.current?.eyeResult) setResult(completed.current.eyeResult);
      else setLoadFailed(true);
    }}
    onMessage={event => receiveResult(event, Date.now())}
    onHttpError={event => {
      if (!isEyeCameraPage(event.nativeEvent.url, uri)) return;
      setMotionOn(false);
      cancelActiveRun();
      setLoadFailed(true);
    }}
    allowingReadAccessToURL={local ? offlineFile?.uri : undefined}
    allowsInlineMediaPlayback mediaCapturePermissionGrantType="prompt" />
    {!motionOn && (battery || offlineControls) ? <View style={styles.footer}>
      {offlineControls}
      {battery ? <Button secondary onPress={() => { cancelActiveRun(); battery.onExit(); }}>{t('Về thiết lập bài')}</Button> : null}
    </View> : null}
  </View> : null;
}

const styles = StyleSheet.create({
  duration: { color: colors.text, backgroundColor: colors.surface, fontWeight: '600', textAlign: 'center', paddingVertical: 6 },
  web: { flex: 1, backgroundColor: colors.background },
  message: { flex: 1, justifyContent: 'center', padding: 20, gap: 16, backgroundColor: colors.background },
  text: { color: colors.text, fontSize: 17, lineHeight: 24 },
  footer: { padding: 10, backgroundColor: colors.surface, borderTopColor: colors.divider, borderTopWidth: 1 },
  notes: { minHeight: 84 },
  retake: { padding: 16, gap: 10, borderRadius: 18, borderWidth: 1, borderColor: '#EBD7A0', backgroundColor: '#FFF7E3' },
  retakeTitle: { color: '#563806', fontWeight: '700', fontSize: 18, lineHeight: 24 },
  retakeText: { color: '#563806', fontSize: 16, lineHeight: 22 },
});
