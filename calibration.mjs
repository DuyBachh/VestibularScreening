export const calibrationPositions = ['center', 'left', 'right', 'up', 'down'];

export function eyePosition(landmarks, vertical = false) {
  const ratios = [[468, 33, 133], [473, 362, 263]].map(([iris, a, b]) => {
    const center = landmarks?.[iris], start = landmarks?.[a], end = landmarks?.[b];
    if (!center || !start || !end) return NaN;
    const dx = end.x - start.x, dy = end.y - start.y;
    const widthSquared = dx ** 2 + dy ** 2;
    if (widthSquared <= .0001) return NaN;
    const x = center.x - start.x, y = center.y - start.y;
    return vertical ? (y * dx - x * dy) / widthSquared : (x * dx + y * dy) / widthSquared;
  });
  return ratios.every(value => vertical ? Math.abs(value) <= .5 : value >= 0 && value <= 1) ? (ratios[0] + ratios[1]) / 2 : NaN;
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
  const verticalFloor = Math.max(.007, 3 * Math.max(noise.centerY, noise.up, noise.down));
  const horizontal = test === 'vertical-saccades' || (Math.abs(leftGap) >= horizontalFloor &&
    Math.abs(rightGap) >= horizontalFloor && Math.sign(leftGap) === Math.sign(rightGap));
  const vertical = test !== 'vertical-saccades' && test !== 'gaze-evoked' || (Math.abs(upGap) >= verticalFloor &&
    Math.abs(downGap) >= verticalFloor && Math.sign(upGap) === Math.sign(downGap));
  if (!horizontal && !vertical) return 'both';
  if (!horizontal) return 'horizontal';
  if (!vertical) return 'vertical';
  return null;
}
