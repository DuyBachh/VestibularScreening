import { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useCameraPermissions } from 'expo-camera';
import { Button } from '../../components/Button';
import { colors } from '../../constants/theme';
import { t } from '../language/language.js';
import { summarizeTiming } from './timingReport.js';
import { liveEyeQuality } from './liveEyeQuality.js';
import { cameraCalibrationPositions, evaluateCameraCalibration, positiveCentimeters } from '../analysis/cameraCalibration.js';

/** @typedef {{start:()=>Promise<void>, markCue:(position:number)=>Promise<void>, stop:()=>Promise<Parameters<typeof summarizeTiming>[0]>, liveFrames:()=>Promise<Parameters<typeof liveEyeQuality>[0]>}} EyeTimingModule */
export const eyeTiming = Platform.OS === 'ios'
  ? requireOptionalNativeModule('ExpoEyeTiming')
  : null;

export function EyeTimingProbe() {
  const [, requestPermission] = useCameraPermissions();
  const [running, setRunning] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [cue, setCue] = useState(0);
  const [step, setStep] = useState(0);
  const [spanText, setSpanText] = useState('');
  const [distanceText, setDistanceText] = useState('');
  const [calibrationConfig, setCalibrationConfig] = useState(/** @type {{spanCm:number,distanceCm:number}|null} */ (null));
  const [calibration, setCalibration] = useState(/** @type {ReturnType<typeof evaluateCameraCalibration>} */ (null));
  const [calibrationFailed, setCalibrationFailed] = useState(false);
  const [result, setResult] = useState(/** @type {ReturnType<typeof summarizeTiming>} */ (null));
  const [error, setError] = useState(false);
  const [quality, setQuality] = useState(/** @type {ReturnType<typeof liveEyeQuality>} */ (null));
  const cancelProbe = useRef(/** @type {(() => void)|null} */ (null));
  const module = /** @type {EyeTimingModule|null} */ (eyeTiming);

  useEffect(() => {
    if (!running || !module) return;
    let cancelled = false;
    let mounted = true;
    let timeout = /** @type {ReturnType<typeof setTimeout>|undefined} */ (undefined);
    let wake = /** @type {(() => void)|undefined} */ (undefined);
    let poll = /** @type {ReturnType<typeof setInterval>|undefined} */ (undefined);
    let polling = false;
    function cancel() {
      cancelled = true;
      clearTimeout(timeout);
      clearInterval(poll);
      wake?.();
    }
    cancelProbe.current = cancel;
    const state = AppState.addEventListener('change', next => { if (next !== 'active') cancel(); });
    async function run() {
      if (!module) return;
      let started = false;
      try {
        await module.start();
        started = true;
        if (!cancelled) poll = setInterval(async () => {
          if (polling || cancelled) return;
          polling = true;
          const frames = await module.liveFrames().catch(() => null);
          if (!cancelled) setQuality(frames ? liveEyeQuality(frames) : null);
          polling = false;
        }, 250);
        // Allow camera frames to arrive before the first measured cue.
        const positions = calibrationConfig ? [...cameraCalibrationPositions, null] : [-1, 1, 0, -1, null];
        for (const [index, position] of positions.entries()) {
          if (cancelled) break;
          await new Promise(resolve => {
            wake = () => resolve(undefined);
            timeout = setTimeout(wake, calibrationConfig && index > 0 ? 1700 : 1000);
          });
          if (cancelled || position === null) break;
          setCue(position);
          setStep(index + 1);
          await module.markCue(position);
        }
      } catch {
        if (!cancelled) setError(true);
      } finally {
        clearInterval(poll);
        if (started) {
          const capture = await module.stop().catch(() => null);
          if (!cancelled) {
            if (calibrationConfig) {
              const checked = capture && evaluateCameraCalibration({ ...capture, ...calibrationConfig });
              setCalibration(checked);
              setCalibrationFailed(!checked?.left || !checked?.right);
            } else {
              const summary = capture && summarizeTiming(capture);
              setResult(summary);
              if (!summary) setError(true);
            }
          }
        }
        if (mounted) setRunning(false);
      }
    }
    void run();
    return () => {
      mounted = false;
      cancel();
      cancelProbe.current = null;
      state.remove();
    };
  }, [module, running, calibrationConfig]);

  /** @param {{spanCm:number,distanceCm:number}|null} [configuration] */
  async function start(configuration = null) {
    if (running || authorizing) return;
    Keyboard.dismiss();
    setAuthorizing(true);
    setError(false);
    setResult(null);
    setCalibration(null);
    setCalibrationFailed(false);
    setQuality(null);
    setCue(0);
    setStep(0);
    try {
      const permission = await requestPermission();
      if (permission.granted && AppState.currentState === 'active') {
        setCalibrationConfig(configuration);
        setRunning(true);
      }
      else setError(true);
    } catch { setError(true); }
    finally { setAuthorizing(false); }
  }

  const spanCm = positiveCentimeters(spanText);
  const distanceCm = positiveCentimeters(distanceText);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>{t('Thử đồng bộ camera và chấm')}</Text>
    <Text style={styles.body}>{running && calibrationConfig
      ? step === 6 ? t('Nhìn giữ điểm đối chứng') : t('Hiệu chỉnh camera · {0}/5', [step])
      : t('Thử đồng bộ khoảng 5 giây hoặc hiệu chỉnh camera bằng 5 điểm và 1 điểm đối chứng.')}</Text>
    <View style={styles.stage} accessible={false}>
      {!running ? <><View style={[styles.ruler, { left: '15%' }]} /><View style={[styles.ruler, { left: '85%' }]} /></> : null}
      <View style={[styles.dot, { left: `${50 + 35 * cue}%` }]} />
    </View>
    {running ? <View style={[styles.quality, quality?.stable ? styles.stable : styles.low]}>
      <Text style={styles.title}>{quality ? (quality.stable ? t('Tín hiệu camera ổn định') : t('Tín hiệu camera cần kiểm tra')) : t('Đang chờ khung camera…')}</Text>
      {quality ? <>
        <Text style={styles.body}>{t('Có đủ hai mắt trong {0}% khung gần nhất', [Math.round(quality.coverage * 100)])}</Text>
        {quality.dark ? <Text style={styles.error}>{t('Hình ảnh tối. Thử chiếu sáng đều vào mặt.')}</Text> : null}
        {quality.moving ? <Text style={styles.error}>{t('Khuôn mặt dịch chuyển trong ảnh. Giữ đầu và điện thoại ổn định.')}</Text> : null}
        <View style={styles.eyeTracks} accessible={false}>
          {[quality.left, quality.right].map((position, index) => <View key={index} style={styles.eyeTrack}>
            {position !== null ? <View style={[styles.eyeMarker, { left: `${position * 100}%` }]} /> : null}
          </View>)}
        </View>
      </> : null}
    </View> : null}
    {running ? <Button secondary onPress={() => cancelProbe.current?.()}>{t('Dừng thử')}</Button>
      : <>
        <Button secondary disabled={authorizing} onPress={() => { void start(); }}>{t('Bắt đầu thử đồng bộ')}</Button>
        <Text style={styles.title}>{t('Hiệu chỉnh camera')}</Text>
        <Text style={styles.body}>{t('Đo khoảng cách giữa hai vạch trên màn hình và khoảng cách từ mắt đến màn hình. Đặt màn hình thẳng trước mặt và giữ nguyên khi đo.')}</Text>
        <Text style={styles.body}>{t('Khoảng cách giữa hai vạch (cm)')}</Text>
        <TextInput style={styles.input} accessibilityLabel={t('Khoảng cách giữa hai vạch (cm)')} value={spanText} onChangeText={setSpanText} keyboardType="decimal-pad" maxLength={8} editable={!authorizing} />
        <Text style={styles.body}>{t('Khoảng cách từ mắt đến màn hình (cm)')}</Text>
        <TextInput style={styles.input} accessibilityLabel={t('Khoảng cách từ mắt đến màn hình (cm)')} value={distanceText} onChangeText={setDistanceText} keyboardType="decimal-pad" maxLength={8} editable={!authorizing} />
        <Button loading={authorizing} disabled={spanCm === null || distanceCm === null} onPress={() => {
          if (spanCm !== null && distanceCm !== null) void start({ spanCm, distanceCm });
        }}>{t('Bắt đầu hiệu chỉnh')}</Button>
      </>}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{t('Không thu đủ dữ liệu thử. Hãy kiểm tra quyền camera và chạy lại.')}</Text> : null}
    {result ? <Text style={styles.body}>{t('{0} khung · {1} fps · khoảng khung lớn nhất {2} ms · {3}/{4} mốc chấm nằm trong lượt', [
      result.frames, result.fps.toFixed(1), result.maxGapMs.toFixed(1), result.cuesInRecording, result.cues,
    ])}</Text> : null}
    {result ? <Text style={styles.body}>{t('Có điểm mốc cả hai mắt: {0}/{1} khung ({2}%)', [
      result.bothEyes, result.frames, Math.round(result.bothEyes * 100 / result.frames),
    ])}</Text> : null}
    {result?.visionMedianMs != null ? <Text style={styles.body}>{t('Thời gian xử lý Vision trung vị: {0} ms/khung', [result.visionMedianMs.toFixed(1)])}</Text> : null}
    {result && (result.bothEyes / result.frames < .8 || result.cuesInRecording < 4) ? <Text style={styles.error}>{t('Lượt thử thiếu khung mắt hoặc mốc chấm. Hãy chạy lại.')}</Text> : null}
    {calibrationFailed ? <Text accessibilityRole="alert" style={styles.error}>{t('Hiệu chỉnh chưa đạt. Giữ máy ổn định, nhìn giữ từng chấm rồi thử lại.')}</Text> : null}
    {calibration?.left && calibration.right ? <Text style={styles.body}>{t('Sai số điểm đối chứng · Trái {0}° · Phải {1}°', [
      calibration.left.checkErrorDeg.toFixed(2), calibration.right.checkErrorDeg.toFixed(2),
    ])}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, backgroundColor: colors.surface, borderRadius: 16 },
  title: { color: colors.text, fontSize: 19, lineHeight: 27, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 16, lineHeight: 22 },
  stage: { backgroundColor: colors.tint, borderRadius: 12, height: 96, justifyContent: 'center' },
  dot: { position: 'absolute', width: 16, height: 16, marginLeft: -8, borderRadius: 8, backgroundColor: colors.primary },
  ruler: { position: 'absolute', width: 2, height: 20, marginLeft: -1, backgroundColor: colors.muted },
  input: { minHeight: 48, padding: 10, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 12 },
  quality: { padding: 12, gap: 8, borderRadius: 12 },
  stable: { backgroundColor: colors.successTint },
  low: { backgroundColor: '#FFF4D6' },
  eyeTracks: { flexDirection: 'row', gap: 16, paddingHorizontal: 6 },
  eyeTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surface },
  eyeMarker: { position: 'absolute', width: 12, height: 12, marginLeft: -6, borderRadius: 6, backgroundColor: colors.primary },
});
