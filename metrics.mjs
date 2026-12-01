const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const rounded = value => value === null ? null : Math.round(value * 100) / 100;

export function scoreTransition(samples, cue, from, to, anti = false, minSpan = .015, toAngle) {
  const span = to - from;
  if (!Number.isFinite(span) || Math.abs(span) < minSpan) return null;
  const usable = samples.filter(({ time }) => time >= cue && time - cue <= 1000);
  const progress = value => (value - from) / span;
  let response;
  let correction = null;
  let peak = 0;
  let angularPeak = null;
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
      const a = toAngle?.(previous.value), b = toAngle?.(point.value);
      if (Number.isFinite(a) && Number.isFinite(b)) angularPeak = Math.max(angularPeak ?? 0, Math.abs(a - b) * 1000 / (point.time - previous.time));
    }
    if (point.time - response.time >= 300) last = value;
  }
  if (!response) return null;
  return { latency: response.time - cue, correct: response.correct, correction, peak, angularPeak, endpoint: last ?? null };
}

export function angularPursuitSpeed(trace, toAngle, stimulusAt) {
  let travel = 0, time = 0;
  let previous;
  for (const point of trace) {
    if (!previous || point.time - previous.time > 600) { previous = point; continue; }
    const elapsed = point.time - previous.time;
    if (elapsed < 350) continue;
    const from = toAngle(previous.x), to = toAngle(point.x);
    const a = stimulusAt('smooth-pursuit', previous.time), b = stimulusAt('smooth-pursuit', point.time);
    if (from !== null && to !== null && a && b && a.leg === b.leg) {
      travel += Math.abs(to - from);
      time += elapsed;
    }
    previous = point;
  }
  return time >= 3000 ? rounded(travel * 1000 / time) : null;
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

/** Count well-sampled, rapid movements that close an existing lag behind the dot. */
export function countCatchUpSaccades(trace, points, stimulusAt, durationMs) {
  const span = points.right - points.left;
  if (!Number.isFinite(span) || Math.abs(span) < .03) return null;
  const observed = [0, 0];
  let count = 0, lastEvent = -Infinity;
  const position = point => (point.x - points.left) / span;
  const target = cue => (cue.x - 8) / 84;
  for (let i = 1; i + 1 < trace.length; i++) {
    const previous = trace[i - 1], current = trace[i], next = trace[i + 1];
    const dt = current.time - previous.time, confirmDt = next.time - current.time;
    if (dt < 35 || dt > 145 || confirmDt < 35 || confirmDt > 145) continue;
    const before = stimulusAt('smooth-pursuit', previous.time);
    const cue = stimulusAt('smooth-pursuit', current.time);
    const after = stimulusAt('smooth-pursuit', next.time);
    if (!after || !cue || !before || before.leg !== after.leg ||
        previous.time % 3000 < 250 || next.time % 3000 > 2750) continue;
    const direction = Math.sign(cue.x - before.x);
    observed[direction > 0 ? 0 : 1] += dt;
    const lag = (target(before) - position(previous)) * direction;
    const previousError = Math.abs(target(before) - position(previous));
    const error = Math.abs(target(cue) - position(current));
    const confirmedError = Math.abs(target(after) - position(next));
    const travel = (position(current) - position(previous)) * direction;
    const targetTravel = Math.abs(target(cue) - target(before));
    if (lag < .06 || travel < Math.max(.07, targetTravel * 2.8) ||
        previousError - error < .04 || confirmedError > previousError - .03 ||
        current.time - lastEvent < 220) continue;
    count++;
    lastEvent = current.time;
  }
  const minObservedPerDirection = durationMs * .22;
  return observed.every(time => time >= minObservedPerDirection) ? count : null;
}

/** Engineering estimate from horizontal slow slopes followed by visible return movements. */
export function oknMetrics(trace, points, width, stripeSpeed, reversalMs, toAngle) {
  const span = points.right - points.left;
  const velocities = [[], []];
  const angularVelocities = [[], []];
  const samples = [];
  if (Number.isFinite(span) && Math.abs(span) >= .03 && width > 0 && stripeSpeed > 0) {
    // Calibration targets are at 8% and 92% of the same viewport.
    const scale = .84 * width / span;
    let lastPhase = -1;
    for (const point of trace) {
      const phase = point.time < reversalMs ? 0 : 1;
      if (phase !== lastPhase) { samples.length = 0; lastPhase = phase; }
      if (point.time - phase * reversalMs < 1000) continue;
      const position = point.x * scale * (phase === 0 ? 1 : -1);
      const previous = samples.at(-1);
      if (previous && point.time - previous.time > 180) samples.length = 0;
      if (samples.length && position - previous.position < -6) {
        const window = samples.filter(sample => previous.time - sample.time <= 1000);
        const duration = previous.time - window[0].time;
        const velocity = (previous.position - window[0].position) * 1000 / duration;
        const forward = window.slice(1).filter((sample, index) => sample.position >= window[index].position - 1.5).length;
        if (window.length >= 4 && duration >= 220 && forward >= .7 * (window.length - 1) &&
            velocity >= stripeSpeed * .08 && velocity <= stripeSpeed * 2.5) {
          velocities[phase].push(velocity);
          if (toAngle) {
            const angles = window.map(sample => toAngle(sample.x));
            if (angles.every(Number.isFinite)) {
              angularVelocities[phase].push(Math.abs(angles.at(-1) - angles[0]) * 1000 / duration);
            }
          }
        }
        samples.length = 0;
      }
      samples.push({ time: point.time, position, x: point.x });
      while (point.time - samples[0].time > 1200) samples.shift();
    }
  }
  const medianOfCycles = values => values.length >= 3 ? middle(values) : null;
  const [right, left] = velocities.map(medianOfCycles);
  const [angularRight, angularLeft] = angularVelocities.map(medianOfCycles);
  const bilateral = right !== null && left !== null;
  return {
    oknRightGain: right === null ? null : rounded(right / stripeSpeed),
    oknLeftGain: left === null ? null : rounded(left / stripeSpeed),
    oknGain: bilateral ? rounded((right + left) / (2 * stripeSpeed)) : null,
    oknEyeSpeed: bilateral ? rounded((right + left) / 2) : null,
    asymmetry: bilateral ? rounded(100 * Math.abs(right - left) / (right + left)) : null,
    ...(toAngle ? { oknAngularSpeed: angularRight === null || angularLeft === null
      ? null : rounded((angularRight + angularLeft) / 2) } : {}),
  };
}

const middle = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};

/** Estimate repeating inward drift and fast outward returns during each eccentric hold. */
export function gazeMetrics(trace, points, centerY, angles) {
  const holds = [
    { axis: 'x', center: points.center, target: points.left },
    { axis: 'x', center: points.center, target: points.right },
    { axis: 'y', center: centerY, target: points.up },
    { axis: 'y', center: centerY, target: points.down },
  ];
  const estimates = holds.map(({ axis, center, target }, index) => {
    const span = Math.abs(target - center);
    if (!Number.isFinite(span) || span < .006) return null;
    const outward = Math.sign(target - center);
    const start = (index + 1) * 12000;
    const frames = trace.filter(sample => sample.time >= start + 1500 && sample.time < start + 12000);
    const speeds = [], angularSpeeds = [], periods = [];
    let window = [], lastReset, observed = 0;
    for (const frame of frames) {
      const position = (frame[axis] - center) * outward;
      const time = frame.time;
      if (position < span * .15 || position > span * 2) { window = []; lastReset = undefined; continue; }
      const previous = window.at(-1);
      if (previous && time - previous.time > 180) { window = []; lastReset = undefined; }
      else if (previous) {
        observed += time - previous.time;
        const reset = position - previous.position;
        if (reset >= Math.max(.004, span * .18)) {
          const duration = previous.time - window[0].time;
          const drift = window[0].position - previous.position;
          const inwardSteps = window.slice(1).filter((sample, i) => sample.position <= window[i].position + .002).length;
          if (window.length >= 4 && duration >= 220 && drift >= Math.max(.003, span * .12) &&
              reset >= drift * .5 && inwardSteps >= .7 * (window.length - 1)) {
            speeds.push(1000 * drift / duration);
            const toAngle = angles?.[axis];
            const fromAngle = toAngle?.(center + window[0].position * outward);
            const endAngle = toAngle?.(center + previous.position * outward);
            if (Number.isFinite(fromAngle) && Number.isFinite(endAngle)) angularSpeeds.push(1000 * Math.abs(endAngle - fromAngle) / duration);
            if (lastReset !== undefined && time - lastReset >= 260 && time - lastReset <= 2500) periods.push(time - lastReset);
            lastReset = time;
          } else lastReset = undefined;
          window = [];
        }
      }
      window.push({ time, position });
      while (time - window[0].time > 1000) window.shift();
    }
    if (observed < 3000 || speeds.length < 3 || periods.length < 2) return null;
    return { direction: index + 1, count: speeds.length, speed: middle(speeds), frequency: 1000 / middle(periods),
      angularSpeed: angularSpeeds.length >= 3 ? rounded(middle(angularSpeeds)) : null };
  }).filter(Boolean);
  const strongest = estimates.sort((a, b) => b.count - a.count)[0];
  return {
    spv: strongest ? Math.round(strongest.speed * 10000) / 10000 : null,
    beatFrequency: strongest ? rounded(strongest.frequency) : null,
    nystagmusDirection: strongest?.direction ?? null,
    ...(angles ? { angularSpv: strongest?.angularSpeed ?? null } : {}),
  };
}
