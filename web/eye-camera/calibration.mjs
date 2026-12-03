export const calibrationPositions = ['center', 'left', 'right', 'up', 'down'];

export function eyePosition(landmarks, vertical = false, eye = null) {
  const ratios = [[468, 33, 133], [473, 362, 263]].map(([iris, a, b]) => {
    const center = landmarks?.[iris], start = landmarks?.[a], end = landmarks?.[b];
    if (!center || !start || !end) return NaN;
    const dx = end.x - start.x, dy = end.y - start.y;
    const widthSquared = dx ** 2 + dy ** 2;
    if (widthSquared <= .0001) return NaN;
    const x = center.x - start.x, y = center.y - start.y;
    return vertical ? (y * dx - x * dy) / widthSquared : (x * dx + y * dy) / widthSquared;
  });
  const valid = value => vertical ? Math.abs(value) <= .5 : value >= 0 && value <= 1;
  if (eye !== null) return valid(ratios[eye]) ? ratios[eye] : NaN;
  return ratios.every(valid) ? (ratios[0] + ratios[1]) / 2 : NaN;
}

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

export function calibrationPoint(samples) {
  if (samples.length < 6 || samples.at(-1).time - samples[0].time < 420) return null;
  const values = samples.map(sample => sample.value);
  const value = median(values);
  const noise = median(values.map(sample => Math.abs(sample - value)));
  const inliers = values.filter(sample => Math.abs(sample - value) <= .025);
  if (inliers.length < values.length * .8 || noise > .01) return null;
  return { value, noise };
}

export function calibrationIssue(points, centerY, noise, test) {
  const { left, center, right } = points;
  const leftGap = center - left, rightGap = right - center;
  const upGap = centerY - points.up, downGap = points.down - centerY;
  const horizontalFloor = Math.max(.015, 3 * Math.max(noise.center, noise.left, noise.right));
  const verticalFloor = Math.max(.006, 3 * Math.max(noise.centerY, noise.up, noise.down));
  const horizontal = test === 'vertical-saccades' || (Math.abs(leftGap) >= horizontalFloor &&
    Math.abs(rightGap) >= horizontalFloor && Math.sign(leftGap) === Math.sign(rightGap));
  const vertical = test !== 'vertical-saccades' && test !== 'gaze-evoked' || (Math.abs(upGap) >= verticalFloor &&
    Math.abs(downGap) >= verticalFloor && Math.sign(upGap) === Math.sign(downGap));
  if (!horizontal && !vertical) return 'both';
  if (!horizontal) return 'horizontal';
  if (!vertical) return 'vertical';
  return null;
}

export function chooseVerticalEye(eyes) {
  const candidates = eyes.map((points, index) => {
    if (!points.center || !points.up || !points.down) return null;
    const a = points.center.value - points.up.value;
    const b = points.down.value - points.center.value;
    const noise = Math.max(points.center.noise, points.up.noise, points.down.noise);
    const margin = Math.min(Math.abs(a), Math.abs(b)) - Math.max(.006, 3 * noise);
    return Math.sign(a) === Math.sign(b) && margin >= 0 ? { index, margin } : null;
  }).filter(Boolean);
  return candidates.sort((a, b) => b.margin - a.margin)[0]?.index ?? null;
}

export const ANGULAR_CHECK_POSITION = 68;

export function measuredGeometry(distance, size) {
  if (!Number.isFinite(distance) || !Number.isFinite(size) || distance < 15 || distance > 100 || size < 3 || size > 30) return null;
  return { distance, size };
}

export function angularCalibration(points, geometry, vertical = false) {
  const { left, center, right, check } = vertical
    ? { left: points.up, center: points.centerY, right: points.down, check: points.checkY }
    : points;
  if (!geometry || ![left, center, right, check].every(Number.isFinite) ||
      (center - left) * (right - center) <= 0) return null;
  const angleAt = percent => Math.atan(geometry.size * (percent - 50) / (100 * geometry.distance)) * 180 / Math.PI;
  const toAngle = value => {
    if (value < Math.min(left, right) || value > Math.max(left, right)) return null;
    const side = (value - center) / (right - center);
    const percent = side >= 0 ? 50 + 42 * side : 50 - 42 * (value - center) / (left - center);
    return angleAt(percent);
  };
  const observed = toAngle(check);
  const expected = angleAt(ANGULAR_CHECK_POSITION);
  const error = observed === null ? null : Math.abs(expected - observed);
  const accepted = error !== null && error <= Math.min(2, expected * .35);
  return { error, toAngle: accepted ? toAngle : null };
}
