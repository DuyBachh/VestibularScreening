/** Quality indicators for the engineering preview, based on the last second. */
export function cameraQuality(samples, now) {
  const recent = samples.filter(sample => sample.time >= now - 1000 && sample.time <= now);
  const both = recent.filter(sample => sample.both).length;
  const coverage = recent.length ? both / recent.length : 0;
  const light = recent.filter(sample => Number.isFinite(sample.light));
  const dark = light.length >= 3 && light.filter(sample => sample.light < .18).length / light.length >= .75;
  const anchors = recent.filter(sample => sample.anchor && Number.isFinite(sample.anchor.x) && Number.isFinite(sample.anchor.y));
  const reference = anchors.slice(0, 3);
  const x = reference.map(sample => sample.anchor.x).sort((a, b) => a - b)[1];
  const y = reference.map(sample => sample.anchor.y).sort((a, b) => a - b)[1];
  const displaced = sample => Math.hypot(sample.anchor.x - x, sample.anchor.y - y) > .045;
  // Two consecutive displaced estimates ignore a single corrupted landmark.
  const moved = anchors.some((sample, index) => index >= 4 &&
    sample.time - anchors[index - 1].time <= 240 && displaced(sample) && displaced(anchors[index - 1]));
  return { count: recent.length, coverage, dark, moved, stable: recent.length >= 6 && coverage >= .8 && !dark && !moved };
}
