import { exampleEyeTrace, parseEyeTrace, TRACE_HEADER } from './eyeTrace.js';

export const calibrationAngles = [-10, -5, 0, 5, 10];
export const signalScenarios = /** @type {const} */ ([
  { label: 'Tín hiệu ổn định', start: 0, end: 0 },
  { label: 'Mất tín hiệu ngắn', start: 3500, end: 3550 },
  { label: 'Mất tín hiệu kéo dài', start: 3000, end: 3600 },
]);

export const signalWindowMs = 250;

/** Valid-sample percentage in a trailing window ending at the displayed frame.
 * @param {ReturnType<typeof parseEyeTrace>} samples @param {number} index
 * @returns {{percent: number, status: 'stable'|'intermittent'|'poor'} | null} */
export function playbackSignalQuality(samples, index) {
  const frame = samples[index];
  if (!frame) return null;
  let valid = 0;
  let count = 0;
  for (let i = index; i >= 0 && samples[i].time > frame.time - signalWindowMs; i--) {
    count++;
    if (samples[i].valid) valid++;
  }
  return {
    percent: Math.round(100 * valid / count),
    status: valid === count ? 'stable' : valid / count >= 0.8 ? 'intermittent' : 'poor',
  };
}

/** @param {ReturnType<typeof import('./eyeTrace.js').analyzeEyeTrace>} analysis */
export function demoSignalDetails(analysis) {
  const missing = analysis.samples.filter(frame => !frame.valid);
  const first = missing[0];
  const last = missing.at(-1);
  if (!first || !last) return { label: signalScenarios[0].label, range: null };
  return {
    label: signalScenarios[analysis.quality.ready ? 1 : 2].label,
    range: [first.time, last.time],
  };
}
/** Synthetic sensor response, in arbitrary units. @param {number} angle */
export function sensorReading(angle) { return 1.2 * angle + 3; }

/** Fit angle = slope * sensor + offset using the five synthetic observations.
 * @param {number[]} observations @param {'pursuit'|'saccades'} mode @param {number} [scenarioIndex] */
export function calibratedDemo(observations, mode, scenarioIndex = 1) {
  if (observations.length !== calibrationAngles.length || observations.some(x => !Number.isFinite(x))) throw new Error('Invalid calibration');
  const mean = observations.reduce((sum, x) => sum + x, 0) / observations.length;
  const variance = observations.reduce((sum, x) => sum + (x - mean) ** 2, 0);
  if (!variance) throw new Error('Invalid calibration');
  const slope = observations.reduce((sum, x, i) => sum + (x - mean) * calibrationAngles[i], 0) / variance;
  /** @param {number} raw */
  const correct = raw => slope * (raw - mean);
  const scenario = signalScenarios[scenarioIndex];
  if (!scenario) throw new Error('Invalid signal scenario');
  const rows = parseEyeTrace(exampleEyeTrace(mode)).map(({time, eye, target}) => {
    const valid = eye !== null && !(time >= scenario.start && time < scenario.end);
    return [time, valid ? correct(sensorReading(eye)).toFixed(4) : '', target, Number(valid)].join(',');
  });
  return { csv: [TRACE_HEADER, ...rows].join('\n'), error: Math.abs(correct(sensorReading(7)) - 7) };
}
