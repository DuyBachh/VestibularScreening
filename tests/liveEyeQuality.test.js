import test from 'node:test';
import assert from 'node:assert/strict';
import { liveEyeQuality } from '../src/features/tests/liveEyeQuality.js';

const frames = Array.from({ length: 10 }, (_, i) => ({
  timeMs: 100 + i * 40, leftX: .45, rightX: .55, brightness: .4, faceX: .5, faceY: .5,
}));

test('live camera quality requires recent usable landmarks and flags dark or displaced frames', () => {
  assert.equal(liveEyeQuality({ nowMs: 470, frames }).stable, true);
  assert.equal(liveEyeQuality({ nowMs: 700, frames }), null);
  const dark = frames.map(frame => ({ ...frame, brightness: .1 }));
  assert.equal(liveEyeQuality({ nowMs: 470, frames: dark }).dark, true);
  assert.equal(liveEyeQuality({ nowMs: 470, frames: dark }).stable, false);
  const moving = frames.map((frame, i) => ({ ...frame, faceY: i > 4 ? .56 : .5 }));
  assert.equal(liveEyeQuality({ nowMs: 470, frames: moving }).moving, true);
  const missing = frames.map((frame, i) => ({ ...frame, rightX: i > 6 ? undefined : frame.rightX }));
  const quality = liveEyeQuality({ nowMs: 470, frames: missing });
  assert.equal(quality.coverage, .7);
  assert.equal(quality.right, null);
  assert.equal(quality.stable, false);
});
