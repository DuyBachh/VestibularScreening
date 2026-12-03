import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeSynchronizedSaccades } from '../src/features/analysis/synchronizedSaccades.js';
import { analyzeLandmarkSaccades, fitHorizontalCalibration } from '../src/features/analysis/horizontalCalibration.js';

test('30 fps saccade analysis uses the recorded cue timestamp rather than the next frame', () => {
  const frames = Array.from({ length: 91 }, (_, index) => {
    const timeMs = index * 1000 / 30;
    return { timeMs: 5000 + timeMs, eyeDeg: Math.min(10, Math.max(0, (timeMs - 1200) / 10)) };
  });
  const cues = [{ timeMs: 5000, targetDeg: 0 }, { timeMs: 6003.5, targetDeg: 10 }];
  const result = analyzeSynchronizedSaccades(frames, cues);
  assert.equal(result.acceptedCount, 1);
  assert.equal(result.events[0].cueTimeMs, 1003.5);
  assert.ok(Math.abs(result.latencyMs - 196.5) < 0.001);

  const missing = frames.map(frame => frame.timeMs >= 6150 && frame.timeMs < 6250 ? { ...frame, eyeDeg: null } : frame);
  assert.equal(analyzeSynchronizedSaccades(missing, cues).latencyMs, null);
  assert.throws(() => analyzeSynchronizedSaccades(frames, [
    cues[0], cues[1], { timeMs: 6010, targetDeg: -10 },
  ]), /Multiple cue changes/);
  assert.throws(() => analyzeSynchronizedSaccades(frames, [
    cues[0], { timeMs: 9000, targetDeg: 10 },
  ]), /must cover/);
});

test('mirrored eye coordinates pass an independent check and preserve saccade timing at 30 fps', () => {
  const eyeX = angle => 0.5 - angle / 100;
  const calibration = {
    points: [-12, -6, 0, 6, 12].map(targetDeg => ({ targetDeg, eyeX: eyeX(targetDeg) })),
    check: { targetDeg: 3, eyeX: eyeX(3) }, maxErrorDeg: 0.5,
  };
  const frames = Array.from({ length: 91 }, (_, index) => {
    const timeMs = index * 1000 / 30;
    return { timeMs, eyeX: eyeX(Math.min(10, Math.max(0, (timeMs - 1200) / 10))) };
  });
  frames[80].eyeX = 0.9;
  const cues = [{ timeMs: 0, targetDeg: 0 }, { timeMs: 1003.5, targetDeg: 10 }];
  const result = analyzeLandmarkSaccades(frames, cues, calibration);
  assert.equal(result.acceptedCount, 1);
  assert.ok(Math.abs(result.latencyMs - 196.5) < 0.001);
  assert.ok(result.calibration.checkErrorDeg < 0.001);
  assert.equal(result.calibration.outsideRange, 1);
  assert.equal(result.samples[80].eye, null);
  assert.throws(() => fitHorizontalCalibration(calibration.points, { targetDeg: 3, eyeX: eyeX(4) }, 0.5), /error budget/);
  assert.throws(() => analyzeLandmarkSaccades(frames, [cues[0], { timeMs: 1003.5, targetDeg: 15 }], calibration), /calibrated angle range/);
});
