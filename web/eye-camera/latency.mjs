export function estimateLatency(samples, cueTime, from, to) {
  const travel = to - from;
  if (!Number.isFinite(travel) || Math.abs(travel) < .02) return null;
  const progress = value => (value - from) / travel;
  for (let i = 1; i < samples.length - 1; i++) {
    const before = samples[i - 1], onset = samples[i], after = samples[i + 1];
    if (before.time < cueTime || onset.time - cueTime > 1000) continue;
    if (onset.time - before.time > 150 || after.time - onset.time > 150) continue;
    if (Math.abs(progress(before.value)) <= .2 && progress(onset.value) >= .2 && progress(after.value) >= .45) {
      return Math.round(onset.time - cueTime);
    }
  }
  return null;
}
