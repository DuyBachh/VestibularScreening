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

export function calibrationPoint(samples) {
  if (samples.length < 6) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  if (sorted.at(-2) - sorted[1] > .035) return null;
  return sorted[Math.floor(sorted.length / 2)];
}

export function calibrationIssue(points, centerY) {
  const { left, center, right } = points;
  const leftGap = center - left, rightGap = right - center;
  const upGap = centerY - points.up, downGap = points.down - centerY;
  const horizontal = Math.abs(right - left) >= .05 && Math.abs(leftGap) >= .02 &&
    Math.abs(rightGap) >= .02 && Math.sign(leftGap) === Math.sign(rightGap);
  // Eye travel can be asymmetric around center, especially between looking up and down.
  const vertical = Math.abs(points.down - points.up) >= .016 && Math.abs(upGap) >= .004 &&
    Math.abs(downGap) >= .004 && Math.sign(upGap) === Math.sign(downGap);
  if (!horizontal && !vertical) return 'both';
  if (!horizontal) return 'horizontal';
  if (!vertical) return 'vertical';
  return null;
}
