import { analyzeEyeTrace, TRACE_HEADER } from './eyeTrace.js';

/** @typedef {{timeMs: number, eyeDeg: number | null}} EyeFrame */
/** @typedef {{timeMs: number, targetDeg: number}} TargetCue */

/** Align calibrated frames to a step stimulus. Both streams use the same clock.
 * @param {EyeFrame[]} frames @param {TargetCue[]} cues */
export function analyzeSynchronizedSaccades(frames, cues) {
  if (!Array.isArray(frames) || !Array.isArray(cues) || !frames.length || !cues.length) {
    throw new Error('Eye frames and target cues are required.');
  }
  /** @param {{timeMs: number}[]} items */
  function ordered(items) {
    return items.every((item, index) => Number.isFinite(item?.timeMs)
      && (index === 0 || item.timeMs > items[index - 1].timeMs));
  }
  if (!ordered(frames) || !ordered(cues)) throw new Error('Timestamps must increase strictly within each stream.');
  const start = frames[0].timeMs;
  const end = frames[frames.length - 1].timeMs;
  if (cues[0].timeMs > start || cues[cues.length - 1].timeMs > end) {
    throw new Error('The cue timeline must cover the recording.');
  }
  // The offline detector expects one distinct target step observable per frame.
  for (let i = 0; i < cues.length; i++) {
    const angle = cues[i].targetDeg;
    if (!Number.isFinite(angle) || Math.abs(angle) > 180 || (i > 0 && Math.abs(angle - cues[i - 1].targetDeg) < 2)) {
      throw new Error('Each target cue must be an angular step of at least 2 degrees after the initial position.');
    }
  }
  const rows = [TRACE_HEADER];
  const cueAtFrame = new Map();
  let current = 0;
  while (current + 1 < cues.length && cues[current + 1].timeMs <= start) current++;
  frames.forEach((frame, index) => {
    const previous = current;
    while (current + 1 < cues.length && cues[current + 1].timeMs <= frame.timeMs) current++;
    if (current - previous > 1) throw new Error('Multiple cue changes occurred between video frames.');
    const relative = (frame.timeMs - start).toFixed(6);
    if (current !== previous && index > 0) cueAtFrame.set(Number(relative), cues[current].timeMs - start);
    if (frame.eyeDeg !== null && (!Number.isFinite(frame.eyeDeg) || Math.abs(frame.eyeDeg) > 180)) {
      throw new Error('Eye angle must be calibrated, within ±180 degrees, or null for a missing frame.');
    }
    rows.push([relative, frame.eyeDeg?.toFixed(6) ?? '', cues[current].targetDeg.toFixed(6), frame.eyeDeg === null ? 0 : 1].join(','));
  });
  const result = analyzeEyeTrace(rows.join('\n'), 'saccades');
  const events = result.events.map(event => {
    const cueTimeMs = cueAtFrame.get(event.timeMs);
    if (cueTimeMs === undefined) throw new Error('Detected target event has no matching cue.');
    const latencyMs = event.latencyMs === null ? null : event.latencyMs + event.timeMs - cueTimeMs;
    return { ...event, cueTimeMs, latencyMs };
  });
  const latencies = events.flatMap(event => event.latencyMs === null ? [] : [event.latencyMs]);
  return {
    ...result, events,
    latencyMs: latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : null,
  };
}
