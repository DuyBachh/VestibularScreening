import { fitHorizontalCalibration } from './horizontalCalibration.js';

export const cameraCalibrationPositions = [-1, -.5, 0, .5, 1, .25];
export const cameraCalibrationErrorDeg = 2;

/** @param {string} value */
export function positiveCentimeters(value) {
  const input = value.trim().replace(',', '.');
  return /^\d+(?:\.\d+)?$/.test(input) && Number(input) > 0 && Number.isFinite(Number(input)) ? Number(input) : null;
}

/** @param {{cues:{timeMs:number,position:number}[], eyeFrames?:import('../tests/liveEyeQuality.js').LiveEyeFrame[], spanCm:number,distanceCm:number}} capture */
export function evaluateCameraCalibration({ cues, eyeFrames = [], spanCm, distanceCm }) {
  if (!(spanCm > 0 && Number.isFinite(spanCm) && distanceCm > 0 && Number.isFinite(distanceCm))
    || cues.length !== cameraCalibrationPositions.length
    || cues.some((cue, i) => cue.position !== cameraCalibrationPositions[i] || !Number.isFinite(cue.timeMs)
      || (i > 0 && cue.timeMs - cues[i - 1].timeMs <= 1300))) {
    return null;
  }
  /** @param {'leftX'|'rightX'} side */
  function fitEye(side) {
    const points = [];
    for (const cue of cues) {
      const values = eyeFrames.filter(frame => frame.timeMs >= cue.timeMs + 650 && frame.timeMs <= cue.timeMs + 1300)
        .flatMap(frame => {
          const position = frame[side];
          return position !== undefined && position >= 0 && position <= 1 ? [position] : [];
        }).sort((a, b) => a - b);
      if (values.length < 8) return null;
      const spread = values[Math.floor(values.length * .9)] - values[Math.floor(values.length * .1)];
      if (spread > .025) return null;
      const eyeX = (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
      const targetDeg = Math.atan(cue.position * spanCm / 2 / distanceCm) * 180 / Math.PI;
      points.push({ eyeX, targetDeg });
    }
    try {
      return fitHorizontalCalibration(points.slice(0, 5), points[5], cameraCalibrationErrorDeg);
    } catch { return null; }
  }
  return { left: fitEye('leftX'), right: fitEye('rightX') };
}
