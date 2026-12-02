import { analyzeSynchronizedSaccades } from './synchronizedSaccades.js';

/** @typedef {{eyeX: number, targetDeg: number}} CalibrationPoint */
/** @typedef {{timeMs: number, eyeX: number | null}} LandmarkFrame */

/** Fit a single horizontal axis and check it against a separate observation.
 * @param {CalibrationPoint[]} points @param {CalibrationPoint} check @param {number} maxErrorDeg */
export function fitHorizontalCalibration(points, check, maxErrorDeg) {
  if (!Array.isArray(points) || points.length < 5 || points.length > 9
      || !Number.isFinite(maxErrorDeg) || maxErrorDeg <= 0) {
    throw new Error('Calibration requires five to nine points and a positive error budget.');
  }
  if ([...points, check].some(point => !point || !Number.isFinite(point.eyeX) || !Number.isFinite(point.targetDeg) || Math.abs(point.targetDeg) > 180)) {
    throw new Error('Calibration observations must contain finite eye positions and target angles.');
  }
  const sorted = [...points].sort((a, b) => a.targetDeg - b.targetDeg);
  const first = sorted[0], last = sorted[sorted.length - 1];
  const increasing = first.eyeX < last.eyeX;
  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1], current = sorted[i];
    if (current.targetDeg === previous.targetDeg || (increasing ? current.eyeX <= previous.eyeX : current.eyeX >= previous.eyeX)) {
      throw new Error('Calibration targets must be distinct and eye positions must follow one direction.');
    }
  }
  const min = Math.min(first.eyeX, last.eyeX);
  const max = Math.max(first.eyeX, last.eyeX);
  if (check.eyeX < min || check.eyeX > max || check.targetDeg < first.targetDeg
      || check.targetDeg > last.targetDeg || points.some(point => point.targetDeg === check.targetDeg)) {
    throw new Error('The independent check must be at a different angle within the calibrated range.');
  }
  const meanX = points.reduce((sum, point) => sum + point.eyeX, 0) / points.length;
  const meanTarget = points.reduce((sum, point) => sum + point.targetDeg, 0) / points.length;
  const variance = points.reduce((sum, point) => sum + (point.eyeX - meanX) ** 2, 0);
  const slope = points.reduce((sum, point) => sum + (point.eyeX - meanX) * (point.targetDeg - meanTarget), 0) / variance;
  /** @param {number} eyeX */
  function project(eyeX) { return meanTarget + slope * (eyeX - meanX); }
  const checkErrorDeg = Math.abs(project(check.eyeX) - check.targetDeg);
  const fitRmsDeg = Math.sqrt(points.reduce((sum, point) => sum + (project(point.eyeX) - point.targetDeg) ** 2, 0) / points.length);
  if (!Number.isFinite(checkErrorDeg) || !Number.isFinite(fitRmsDeg) || checkErrorDeg > maxErrorDeg || fitRmsDeg > maxErrorDeg) {
    throw new Error('Calibration exceeded the error budget. Repeat calibration before analysis.');
  }
  return { project, min, max, minTarget: first.targetDeg, maxTarget: last.targetDeg, checkErrorDeg, fitRmsDeg };
}

/**
 * @param {LandmarkFrame[]} frames @param {Parameters<typeof analyzeSynchronizedSaccades>[1]} cues
 * @param {{points: CalibrationPoint[], check: CalibrationPoint, maxErrorDeg: number}} calibration
 */
export function analyzeLandmarkSaccades(frames, cues, calibration) {
  const { project, min, max, minTarget, maxTarget, checkErrorDeg, fitRmsDeg } = fitHorizontalCalibration(calibration.points, calibration.check, calibration.maxErrorDeg);
  if (cues.some(cue => cue.targetDeg < minTarget || cue.targetDeg > maxTarget)) {
    throw new Error('The target exceeds the calibrated angle range.');
  }
  let outsideRange = 0;
  const angles = frames.map(({ timeMs, eyeX }) => {
    if (eyeX === null) return { timeMs, eyeDeg: null };
    if (!Number.isFinite(eyeX)) throw new Error('Eye position must be finite or null.');
    if (eyeX < min || eyeX > max) {
      outsideRange++;
      return { timeMs, eyeDeg: null };
    }
    return { timeMs, eyeDeg: project(eyeX) };
  });
  return {
    ...analyzeSynchronizedSaccades(angles, cues),
    calibration: { points: calibration.points.length, checkErrorDeg, fitRmsDeg, outsideRange },
  };
}
