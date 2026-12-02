import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeTiming } from '../src/features/tests/timingReport.js';

test('timing summary measures gaps on the shared clock and excludes cues outside the capture', () => {
  assert.deepEqual(summarizeTiming({
    frameTimesMs: [1000, 1032, 1064, 1128],
    cues: [{ timeMs: 999, position: -1 }, { timeMs: 1060, position: 1 }, { timeMs: 1128, position: 0 }],
    eyeFrames: [
      { timeMs: 1000, leftX: 0.4, rightX: 0.5 },
      { timeMs: 1032, leftX: 0.4 },
      { timeMs: 1064, leftX: 1.4, rightX: 0.5 },
      { timeMs: 1130, leftX: 0.4, rightX: 0.5 },
    ],
    visionTimesMs: [25, 15, 20, NaN, -1],
  }), { frames: 4, fps: 31.25, maxGapMs: 64, cuesInRecording: 2, cues: 3, bothEyes: 1, visionMedianMs: 20 });
  assert.equal(summarizeTiming({ frameTimesMs: [2000, 1000], cues: [] }), null);
});
