const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const rounded = value => value === null ? null : Math.round(value * 100) / 100;

export function scoreTransition(samples, cue, from, to, anti = false, minSpan = .015) {
  const span = to - from;
  if (!Number.isFinite(span) || Math.abs(span) < minSpan) return null;
  const usable = samples.filter(({ time }) => time >= cue && time - cue <= 1000);
  const progress = value => (value - from) / span;
  let response;
  let correction = null;
  let peak = 0;
  let last;
  for (let i = 1; i < usable.length - 1; i++) {
    const previous = usable[i - 1], point = usable[i], next = usable[i + 1];
    if (point.time - previous.time > 150 || next.time - point.time > 150) continue;
    const value = progress(point.value), nextValue = progress(next.value);
    if (!response && Math.abs(progress(previous.value)) <= .2 &&
        (value >= .2 && nextValue >= .45 || anti && value <= -.2 && nextValue <= -.45)) {
      response = { time: point.time, correct: value > 0 };
    }
    if (!response || !Number.isFinite(value)) continue;
    if (!response.correct && correction === null && value >= .2 && nextValue >= .45) correction = point.time - response.time;
    if (point.time - response.time <= 250 && Number.isFinite(previous.value)) {
      peak = Math.max(peak, Math.abs(point.value - previous.value) * 1000 / (point.time - previous.time));
    }
    if (point.time - response.time >= 300) last = value;
  }
  if (!response) return null;
  return { latency: response.time - cue, correct: response.correct, correction, peak, endpoint: last ?? null };
}

export function transitionMetrics(results, anti) {
  const valid = results.filter(Boolean);
  if (anti) return {
    responseAccuracy: valid.length ? rounded(100 * valid.filter(item => item.correct).length / valid.length) : null,
    responseError: valid.length ? rounded(100 * valid.filter(item => !item.correct).length / valid.length) : null,
    meanLatency: rounded(mean(valid.map(item => item.latency))),
    correctionLatency: rounded(mean(valid.map(item => item.correction).filter(value => value !== null))),
  };
  const endpoint = valid.map(item => item.endpoint).filter(value => value !== null);
  return {
    meanLatency: rounded(mean(valid.map(item => item.latency))),
    peakVelocity: rounded(mean(valid.map(item => item.peak))),
    endpointError: rounded(mean(endpoint.map(value => 100 * Math.abs(value - 1)))),
    overshoot: endpoint.length ? endpoint.filter(value => value > 1.15).length : null,
    undershoot: endpoint.length ? endpoint.filter(value => value < .85).length : null,
  };
}

export function pursuitMetrics(trace, points, stimulusAt) {
  const span = points.right - points.left;
  const gains = [];
  const speeds = [];
  let previous;
  for (const point of trace) {
    if (!previous || point.time - previous.time > 650) { previous = point; continue; }
    if (point.time - previous.time < 350) continue;
    const a = stimulusAt('smooth-pursuit', previous.time), b = stimulusAt('smooth-pursuit', point.time);
    if (a.leg === b.leg) {
      const displacement = point.x - previous.x;
      gains.push(displacement / span / ((b.x - a.x) / 70));
      speeds.push(Math.abs(displacement) * 1000 / (point.time - previous.time));
    }
    previous = point;
  }
  return { pursuitGain: rounded(mean(gains)), trackingVelocity: rounded(mean(speeds)) };
}
