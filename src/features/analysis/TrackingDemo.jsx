import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { Button } from '../../components/Button';
import { colors } from '../../constants/theme';
import { t } from '../language/language.js';
import { calibratedDemo, calibrationAngles, playbackSignalQuality, sensorReading, signalScenarios, signalWindowMs } from './calibratedDemo';
import { parseEyeTrace } from './eyeTrace';

/** @param {{mode:'pursuit'|'saccades', onResult:(csv:string)=>void}} props */
export function TrackingDemo({mode, onResult}) {
  const [points, setPoints] = useState(/** @type {number[]} */ ([]));
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [scenario, setScenario] = useState(1);
  const demo = useMemo(() => points.length === 5 ? calibratedDemo(points, mode, scenario) : null, [points, mode, scenario]);
  const samples = useMemo(() => demo ? parseEyeTrace(demo.csv) : [], [demo]);
  const end = samples.at(-1)?.time ?? 0;
  const running = playing && ms < end;
  useEffect(() => {
    if (!running) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const elapsed = (now - previous) * (slow ? 0.25 : 1);
      previous = now;
      setMs(time => Math.min(end, time + elapsed));
    }, 40);
    return () => clearInterval(timer);
  }, [running, slow, end]);
  const frameIndex = Math.min(samples.length - 1, Math.floor(ms / 10));
  const frame = samples[frameIndex];
  const quality = playbackSignalQuality(samples, frameIndex);
  const angle = calibrationAngles[points.length];
  /** @param {number} value */
  const left = value => /** @type {const} */ (`${10 + (value + 10) * 4}%`);
  /** @param {number} delta */
  function seek(delta) {
    setPlaying(false);
    setMs(time => Math.max(0, Math.min(end, Math.round(time) + delta)));
  }
  return <View style={styles.panel}>
    <Text style={styles.label}>{t('DỮ LIỆU MÔ PHỎNG · DEMO')}</Text>
    <Text style={styles.body}>{t('Kịch bản tín hiệu')}</Text>
    <View style={styles.controls}>
      {signalScenarios.map(({ label }, index) => (
        <Button key={label} secondary={index !== scenario} disabled={index === scenario} onPress={() => {
          setPlaying(false);
          setMs(0);
          setScenario(index);
        }}>{t(label)}</Button>
      ))}
    </View>
    <Text style={styles.body}>{demo ? t('Sai số tại điểm kiểm tra 7°: {0}°', [demo.error.toFixed(2)]) : t('Hiệu chỉnh điểm {0}/5 · {1}°', [points.length + 1, angle])}</Text>
    <View style={styles.stage}>
      <View style={[styles.target, { left: left(frame?.target ?? angle) }]} />
      {frame?.eye != null && <View style={[styles.eye, { left: left(frame.eye) }]} />}
    </View>
    {demo ? <>
      <Text style={styles.body}>{t('● Mục tiêu   ■ Mắt mô phỏng')} · {Math.round(ms)} / {end} ms</Text>
      {quality ? <View style={[styles.quality, styles[quality.status]]}>
        <Text style={styles.qualityTitle}>{t('Chất lượng tín hiệu mô phỏng')}</Text>
        <Text style={styles.qualityTitle}>{quality.percent}% · {t(quality.status === 'stable' ? 'Ổn định' : quality.status === 'intermittent' ? 'Chập chờn' : 'Tín hiệu kém')}</Text>
        <Text style={styles.body}>{t('Tỷ lệ mẫu hợp lệ trong {0} ms gần nhất', [signalWindowMs])} · 100 Hz</Text>
        {frame?.eye == null ? <Text style={styles.body}>{t('Mất tín hiệu mắt mô phỏng')}</Text> : null}
      </View> : null}
      <View style={styles.controls}>
        <Button onPress={() => { if (ms >= end) setMs(0); setPlaying(!running); }}>{running ? t('Tạm dừng') : t('Phát lại')}</Button>
        <Button secondary onPress={() => setSlow(!slow)}>{slow ? '0.25×' : '1×'}</Button>
      </View>
      <View style={styles.controls}>
        <Button secondary disabled={ms === 0} onPress={() => seek(-500)}>−500 ms</Button>
        <Button secondary disabled={ms >= end} onPress={() => seek(500)}>+500 ms</Button>
        <Button secondary onPress={() => { setPlaying(false); setMs(0); }}>{t('Về đầu')}</Button>
      </View>
      <Button onPress={() => onResult(demo.csv)}>{t('Phân tích dữ liệu')}</Button>
    </> : <Button onPress={() => setPoints(previous => previous.length < 5 ? [...previous, sensorReading(calibrationAngles[previous.length])] : previous)}>{t('Ghi điểm mẫu')}</Button>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  label: { color: colors.primary, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  stage: { height: 70, backgroundColor: colors.tint, borderRadius: 12 },
  target: { position: 'absolute', top: 15, width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: colors.primary },
  eye: { position: 'absolute', top: 42, width: 12, height: 12, marginLeft: -6, backgroundColor: colors.danger },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quality: { padding: 12, gap: 4, borderRadius: 12, borderLeftWidth: 4 },
  qualityTitle: { color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  stable: { backgroundColor: colors.successTint, borderLeftColor: colors.success },
  intermittent: { backgroundColor: '#FFF4D6', borderLeftColor: '#925000' },
  poor: { backgroundColor: colors.dangerTint, borderLeftColor: colors.danger },
});
