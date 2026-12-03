import assert from 'node:assert/strict';
import test from 'node:test';
import { createPhoneMotionFilter } from '../src/features/tests/phoneMotion.js';

test('phone motion needs consecutive readings and clears without a usable sensor', () => {
  const filter = createPhoneMotionFilter();
  const still = { acceleration: { x: 0, y: 0, z: 0 } };
  const shaking = { acceleration: { x: 1, y: 0, z: 0 } };
  const rotating = { rotationRate: { alpha: 0, beta: 13, gamma: 0 } };
  assert.equal(filter(shaking), false);
  assert.equal(filter(still), false);
  assert.equal(filter(shaking), false);
  assert.equal(filter(rotating), true);
  for (let i = 0; i < 3; i++) assert.equal(filter(still), true);
  assert.equal(filter(still), false);
  filter(shaking);
  assert.equal(filter(shaking), true);
  assert.equal(filter({ acceleration: null, rotationRate: null }), null);
  assert.equal(filter(still), false);
});
