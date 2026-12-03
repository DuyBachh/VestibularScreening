import assert from 'node:assert/strict';
import test from 'node:test';
import { cameraCalibrationPositions, evaluateCameraCalibration, positiveCentimeters } from '../src/features/analysis/cameraCalibration.js';

test('camera calibration uses actual display geometry and a separate hold-out position', () => {
  const cues = cameraCalibrationPositions.map((position, i) => ({ position, timeMs: i * 1700 }));
  const eyeFrames = cues.flatMap(cue => {
    const degrees = Math.atan(cue.position * 8 / 2 / 25) * 180 / Math.PI;
    return Array.from({ length: 14 }, (_, i) => ({
      timeMs: cue.timeMs + 660 + i * 40, leftX: .5 + degrees / 100, rightX: .55 - degrees / 100,
    }));
  });
  const source = { cues, eyeFrames, spanCm: 8, distanceCm: 25 };
  const result = evaluateCameraCalibration(source);
  assert.ok(result.left.checkErrorDeg < 1e-8);
  assert.ok(result.right.checkErrorDeg < 1e-8);
  const broken = eyeFrames.map(frame => frame.timeMs > cues[5].timeMs ? { ...frame, leftX: .55 } : frame);
  assert.equal(evaluateCameraCalibration({ ...source, eyeFrames: broken }).left, null);
  assert.equal(evaluateCameraCalibration({ ...source, cues: cues.slice(0, 5) }), null);
  assert.equal(positiveCentimeters('8,5'), 8.5);
  assert.equal(positiveCentimeters('8cm'), null);
});
