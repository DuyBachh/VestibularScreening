import assert from 'node:assert/strict';
import test from 'node:test';
import { createNpcHint, npcDistanceCm, npcFaceScale } from '../web/eye-camera/npcAssist.mjs';
import { readNpcResult } from '../src/features/tests/npcResult.js';

test('NPC estimates distance from the calibrated scale and keeps the measurement source', () => {
  const landmarks = [];
  landmarks[33] = { x: .25, y: .5 };
  landmarks[263] = { x: .75, y: .5 };
  landmarks[168] = { x: .5, y: .53 };
  assert.equal(npcFaceScale(landmarks), .5);
  assert.equal(npcDistanceCm(.25, npcFaceScale(landmarks)), 15);
  assert.equal(npcDistanceCm(.25, 0), null);
  landmarks[168].x = .65;
  assert.equal(npcFaceScale(landmarks), null);
  assert.deepEqual(readNpcResult('{"near":15,"recovery":17,"source":"camera"}'), {
    near: 15, recovery: 17, source: 'camera',
  });
  assert.equal(readNpcResult({ near: 2, recovery: 17, source: 'camera' }), null);
  assert.deepEqual(readNpcResult({ near: 2, recovery: 17 }), { near: 2, recovery: 17 });
});

test('NPC hints require sustained changes in each phase and ignore unstable tracking', () => {
  const tracker = createNpcHint();
  let time = 0;
  const frame = (left, face = { x: .5, y: .5 }) => {
    time += 100;
    return tracker.observe({ time, left, right: .45, face });
  };
  const hold = (left, count) => Array.from({ length: count }, () => frame(left));
  assert.equal(hold(.5, 6).at(-1), 'ready');
  assert(!hold(.43, 7).includes('candidate'));
  assert(!hold(.58, 6).includes('candidate'));
  assert.equal(frame(.49), 'ready');
  assert.equal(frame(.58), 'ready');
  assert.equal(hold(.49, 7).at(-1), 'candidate');
  assert.equal(frame(.49, { x: .59, y: .5 }), 'unavailable');
  assert.equal(frame(.49), 'settling');
  tracker.setPhase('recovery');
  assert.equal(hold(.46, 6).at(-1), 'ready');
  assert.equal(hold(.53, 7).at(-1), 'candidate');
  assert.equal(frame(NaN), 'unavailable');
});
