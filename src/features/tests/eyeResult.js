import { t } from '../language/language.js';

/** @typedef {[number, number, number]} EyePoint */
/** @typedef {{total: number, valid: number, latencyMs: number|null, validCues: number, cues: number, trace?: EyePoint[], metrics?: Record<string, number|null>, reference?: string}} EyeResult */

const saccades = ['meanLatency', 'peakVelocity', 'endpointError', 'overshoot', 'undershoot'];
/** @type {Partial<Record<string, string[]>>} */
const metricsByTest = {
  'smooth-pursuit': ['pursuitGain', 'trackingVelocity', 'correctiveSaccades'],
  'horizontal-saccades': saccades,
  'vertical-saccades': saccades,
  'anti-saccade': ['responseAccuracy', 'responseError', 'meanLatency', 'correctionLatency'],
  'gaze-evoked': ['hold0', 'hold1', 'hold2', 'hold3', 'hold4', 'spv', 'beatFrequency', 'nystagmusDirection'],
  okn: ['hold0', 'hold1', 'oknGain', 'oknRightGain', 'oknLeftGain', 'oknEyeSpeed', 'asymmetry'],
  'video-review': ['videoXSpeed', 'videoYSpeed'],
};
/** @type {Partial<Record<string, [string, string, string]>>} */
const metricLabels = {
  pauseCount: ['Số lần tạm dừng', 'Pause count', ''],
  stimulusHorizontalAmplitude: ['Mục tiêu lệch ngang từ tâm', 'Horizontal target eccentricity', '°'],
  stimulusVerticalAmplitude: ['Mục tiêu lệch dọc từ tâm', 'Vertical target eccentricity', '°'],
  stimulusPursuitSpeed: ['Tốc độ mục tiêu trung bình mỗi chiều', 'Mean target speed per sweep', '°/s'],
  stimulusOknCenterSpeed: ['Tốc độ dải tại tâm màn đo', 'Stripe speed at screen center', '°/s'],
  videoXSpeed: ['Tốc độ mắt ngang trung vị trên ảnh', 'Median horizontal eye speed in image space', ' ratio/s'],
  videoYSpeed: ['Tốc độ mắt dọc trung vị trên ảnh', 'Median vertical eye speed in image space', ' ratio/s'],
  angleAccepted: ['Kiểm tra quy đổi góc', 'Angular calibration check', ''],
  gazeAngleX: ['Đối chứng góc ngang', 'Horizontal angular check', ''],
  gazeAngleY: ['Đối chứng góc dọc', 'Vertical angular check', ''],
  angularSpv: ['Vận tốc pha chậm theo góc ước tính', 'Estimated angular slow-phase velocity', '°/s'],
  angleCheckError: ['Sai số tại điểm đối chứng', 'Check-point error', '°'],
  angularPursuitSpeed: ['Tốc độ mắt ước tính', 'Estimated eye speed', '°/s'],
  angularSaccadePeak: ['Tốc độ đỉnh trung bình ước tính', 'Estimated mean peak speed', '°/s'],
  pursuitGain: ['Pursuit gain tương đối', 'Relative pursuit gain', ''],
  trackingVelocity: ['Tốc độ mắt trên ảnh', 'Image-space eye speed', ' ratio/s'],
  correctiveSaccades: ['Số lần giật mắt bù ước tính', 'Estimated catch-up saccades', ''],
  meanLatency: ['Độ trễ trung bình ước tính', 'Estimated mean latency', ' ms'],
  peakVelocity: ['Trung bình tốc độ đỉnh trên ảnh', 'Mean image-space peak speed', ' ratio/s'],
  endpointError: ['Sai số điểm đến theo biên độ', 'Endpoint error relative to excursion', '%'],
  overshoot: ['Lượt vượt mục tiêu', 'Overshoot trials', ''],
  undershoot: ['Lượt chưa tới mục tiêu', 'Undershoot trials', ''],
  responseAccuracy: ['Tỷ lệ phản ứng đúng hướng', 'Correct-direction responses', '%'],
  responseError: ['Tỷ lệ phản ứng sai hướng', 'Wrong-direction responses', '%'],
  correctionLatency: ['Độ trễ sửa sai ước tính', 'Estimated correction latency', ' ms'],
  spv: ['Vận tốc pha chậm ước tính', 'Estimated slow-phase velocity', ' ratio/s'],
  beatFrequency: ['Tần số rung giật ước tính', 'Estimated beat frequency', ' Hz'],
  nystagmusDirection: ['Hướng pha nhanh', 'Fast-phase direction', ''],
  oknGain: ['OKN gain ước tính', 'Estimated OKN gain', ''],
  oknRightGain: ['Gain khi dải sang phải', 'Gain with rightward stripes', ''],
  oknLeftGain: ['Gain khi dải sang trái', 'Gain with leftward stripes', ''],
  oknEyeSpeed: ['Tốc độ mắt quy chiếu màn hình', 'Screen-referenced eye speed', ' px/s'],
  oknAngularSpeed: ['Vận tốc pha chậm OKN theo góc ước tính', 'Estimated angular OKN slow-phase velocity', '°/s'],
  asymmetry: ['Bất đối xứng OKN ước tính', 'Estimated OKN asymmetry', '%'],
};

/** @param {string} key */
export function eyeMeasurementUnit(key) {
  if (key.startsWith('stimulus')) return null;
  if (['angleAccepted', 'angleCheckError', 'gazeAngleX', 'gazeAngleY', 'nystagmusDirection', 'pauseCount'].includes(key)) return null;
  return metricLabels[key]?.[2]?.trim() ?? null;
}

/** @param {unknown} input @returns {EyeResult|null} */
export function readEyeResult(input) {
  if (typeof input === 'string') {
    if (input.length > 90000) return null;
    try { input = JSON.parse(input); } catch { return null; }
  }
  if (!input || typeof input !== 'object') return null;
  const { total, valid, latencyMs, validCues, cues, trace, metrics, reference } = /** @type {EyeResult} */ (input);
  const counts = [total, valid, validCues, cues];
  if (!counts.every(value => Number.isSafeInteger(value) && value >= 0) || total > 2000 ||
      valid > total || cues > 60 || validCues > cues) return null;
  if (latencyMs !== null && (!Number.isInteger(latencyMs) || latencyMs < 0 || latencyMs > 1000 || validCues < 3)) return null;
  if (trace !== undefined && (!Array.isArray(trace) || trace.length > Math.min(120, valid) ||
      !trace.every((point, index) => Array.isArray(point) && point.length === 3 && point.every(Number.isInteger) &&
        point[0] >= 0 && point[0] < 120 && (!index || point[0] > trace[index - 1][0]) &&
        point[1] >= 0 && point[1] <= 1000 && Math.abs(point[2]) <= 500))) return null;
  if (metrics !== undefined && (!metrics || typeof metrics !== 'object' || Array.isArray(metrics) ||
    Object.entries(metrics).some(([key, value]) => !Object.hasOwn(metricLabels, key) && !/^hold[0-4]$/.test(key) ||
      value !== null && (!Number.isFinite(value) || Math.abs(value) > 10000 ||
        key === 'nystagmusDirection' && ![1, 2, 3, 4].includes(value))))) return null;
  return { total, valid, latencyMs, validCues, cues, ...(trace ? { trace } : {}), ...(metrics ? { metrics } : {}),
    ...(typeof reference === 'string' && reference.length <= 40000 ? { reference } : {}) };
}

/** Recommend a retry for technical quality, independent of eye movement findings.
 * @param {EyeResult} result @param {string} test */
export function eyeRetakeReason(result, test) {
  if (!result.total || result.valid / result.total < .7) return 'tracking';
  if (['horizontal-saccades', 'vertical-saccades', 'anti-saccade'].includes(test) &&
      result.cues >= 3 && result.validCues < 3) return 'cues';
  return null;
}

/** Count the core measurements for the selected test, excluding tracking coverage.
 * @param {EyeResult} result @param {string} test */
export function eyeMeasurementCompleteness(result, test) {
  const keys = (metricsByTest[test] ?? []).filter(key => !key.startsWith('hold'));
  if (!result.metrics) return result.latencyMs === null || test !== 'horizontal-saccades'
    ? null : { available: 1, expected: 1 };
  if (!keys.length) return null;
  return {
    available: keys.filter(key => Number.isFinite(result.metrics?.[key])).length,
    expected: keys.length,
  };
}

/** @param {EyePoint[]} trace @param {number} durationMs */
export function eyePlotSegments(trace, durationMs) {
  return [1, 2].map(axis => trace.reduce(/** @type {(segments: {x: number, y: number}[][], point: EyePoint, index: number) => {x: number, y: number}[][]} */ ((segments, point, index) => {
    if (!index || point[0] - trace[index - 1][0] > 1) segments.push([]);
    segments.at(-1)?.push({ x: point[0] * 500 / durationMs, y: (axis === 1 ? 1000 - point[1] : point[2] + 500) / 1000 });
    return segments;
  }), []));
}

/** @param {EyeResult} result @param {string} [language] @param {string} [test] */
export function eyeResultRows(result, language, test = '') {
  /** @param {string} label @param {unknown[]} [args] */
  const tr = (label, args = []) => t(label, args, language);
  const coverage = result.total ? Math.round(100 * result.valid / result.total) : 0;
  const rows = [[tr('Mẫu theo dõi hợp lệ'), `${result.valid}/${result.total} (${coverage}%)`]];
  if (result.cues) {
    rows.push([tr('Lượt đổi mục tiêu hợp lệ'), `${result.validCues}/${result.cues}`]);
  }
  return rows.concat(eyeResultMetrics(result, language, test).slice(1).map(metric => [metric.label, metric.display]));
}

/** @param {EyeResult|null} result @param {string} [language] @param {string} [test] */
export function eyeResultMetrics(result, language, test = '') {
  const coverage = result?.total ? Math.round(100 * result.valid / result.total) : null;
  const unavailable = language === 'en' ? 'Unavailable' : 'Chưa đo được';
  const metrics = [{
    key: 'coverage', label: t('Tỷ lệ mẫu hợp lệ', [], language), value: coverage,
    display: coverage === null ? unavailable : `${coverage}%`,
  }];
  if (!result?.metrics && result?.cues && (!test || test === 'horizontal-saccades')) metrics.push({
    key: 'legacyLatency', label: t('Độ trễ trung vị ước tính', [], language), value: result.latencyMs,
    display: result.latencyMs === null ? t('Chưa đủ mẫu', [], language) : `${result.latencyMs} ms`,
  });
  if (!result?.metrics) return metrics;
  const english = language === 'en';
  const labels = test === 'okn'
    ? english ? ['First stripe direction', 'Reverse stripe direction'] : ['Chiều dải thứ nhất', 'Chiều dải đảo ngược']
    : english ? ['Center hold', 'Left hold', 'Right hold', 'Up hold', 'Down hold'] : ['Giữ giữa', 'Giữ trái', 'Giữ phải', 'Giữ trên', 'Giữ dưới'];
  const angleMetric = {
    'smooth-pursuit': 'angularPursuitSpeed',
    'horizontal-saccades': 'angularSaccadePeak',
    'vertical-saccades': 'angularSaccadePeak',
    okn: 'oknAngularSpeed',
  }[test];
  const angleKeys = typeof result.metrics.angleAccepted === 'number' && (angleMetric || test === 'anti-saccade')
    ? ['angleAccepted', 'angleCheckError', ...(angleMetric ? [angleMetric] : [])] : [];
  if (test === 'gaze-evoked' && typeof result.metrics.gazeAngleX === 'number') angleKeys.push('gazeAngleX', 'gazeAngleY', 'angularSpv');
  const stimulusKeys = ['stimulusHorizontalAmplitude', 'stimulusVerticalAmplitude', 'stimulusPursuitSpeed', 'stimulusOknCenterSpeed']
    .filter(key => typeof result.metrics?.[key] === 'number');
  for (const key of [...(metricsByTest[test] ?? []), ...angleKeys, ...stimulusKeys, 'pauseCount']) {
    const descriptor = metricLabels[key];
    const phase = labels[Number(key.slice(4))];
    const label = descriptor?.[english ? 1 : 0] ?? (english ? `${phase} · Valid samples` : `${phase} · Mẫu hợp lệ`);
    const value = result.metrics[key];
    if (key === 'angleAccepted' || key === 'gazeAngleX' || key === 'gazeAngleY') {
      metrics.push({ key, label, value: null, display: value === 1 ? english ? 'Passed' : 'Đạt' : english ? 'Unavailable' : 'Chưa quy đổi được' });
    } else if (key === 'nystagmusDirection') {
      const directions = english ? ['Left', 'Right', 'Up', 'Down'] : ['Trái', 'Phải', 'Trên', 'Dưới'];
      metrics.push({ key, label, value: null, display: value == null ? unavailable : directions[value - 1] ?? unavailable });
    } else {
      metrics.push({ key, label, value: stimulusKeys.includes(key) ? null : value ?? null, display: value == null ? unavailable : `${value}${descriptor?.[2] ?? '%'}` });
    }
  }
  return metrics;
}
