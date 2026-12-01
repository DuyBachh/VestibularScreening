const threshold = { acceleration: 0.9, rotation: 12 };

/** Engineering thresholds for a capture warning. Inputs use Expo DeviceMotion units.
 * @param {{acceleration?: {x: number, y: number, z: number}|null, rotationRate?: {alpha: number, beta: number, gamma: number}|null}} sample */
function motionSample(sample) {
  const acceleration = sample.acceleration;
  const rotation = sample.rotationRate;
  const linear = acceleration ? Math.hypot(acceleration.x, acceleration.y, acceleration.z) : NaN;
  const angular = rotation ? Math.hypot(rotation.alpha, rotation.beta, rotation.gamma) : NaN;
  if (!Number.isFinite(linear) && !Number.isFinite(angular)) return null;
  return linear >= threshold.acceleration || angular >= threshold.rotation;
}

export function createPhoneMotionFilter() {
  let moving = false;
  let streak = 0;
  /** @param {Parameters<typeof motionSample>[0]} sample */
  return sample => {
    const detected = motionSample(sample);
    if (detected === null) {
      streak = 0;
      moving = false;
      return null;
    }
    if (detected === moving) streak = 0;
    else if (++streak >= (detected ? 2 : 4)) {
      moving = detected;
      streak = 0;
    }
    return moving;
  };
}
