/** Quality indicators for the engineering preview, based on the last second. */
export function cameraQuality(samples, now) {
  const recent = samples.filter(sample => sample.time >= now - 1000 && sample.time <= now);
  const both = recent.filter(sample => sample.both).length;
  const coverage = recent.length ? both / recent.length : 0;
  const light = recent.filter(sample => Number.isFinite(sample.light));
  const dark = light.length >= 3 && light.filter(sample => sample.light < .18).length / light.length >= .75;
  const anchors = recent.filter(sample => sample.anchor && Number.isFinite(sample.anchor.x) && Number.isFinite(sample.anchor.y));
  const first = anchors[0]?.anchor;
  const moved = Boolean(first && anchors.some(({ anchor }) => Math.hypot(anchor.x - first.x, anchor.y - first.y) > .045));
  return { count: recent.length, coverage, dark, moved, stable: recent.length >= 6 && coverage >= .8 && !dark && !moved };
}
