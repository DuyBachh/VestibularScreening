import assert from 'node:assert/strict';
import test from 'node:test';
import { replayMarkersAt } from '../web/eye-camera/replay.mjs';

test('video overlays follow playback time and clear when tracking is missing', () => {
  const left = { x: .3, y: .5, color: 'green' };
  const right = { x: .6, y: .5, color: 'orange' };
  const samples = [
    { time: .1, points: [left, right] },
    { time: .2, points: [] },
    { time: 1, points: [right] },
  ];
  assert.deepEqual(replayMarkersAt(samples, .05), []);
  assert.deepEqual(replayMarkersAt(samples, .18), [left, right]);
  assert.deepEqual(replayMarkersAt(samples, .2), []);
  assert.deepEqual(replayMarkersAt(samples, 1.09), [right]);
  assert.deepEqual(replayMarkersAt(samples, 1.25), []);
  assert.deepEqual(replayMarkersAt(samples, .11), [left, right]);
});
