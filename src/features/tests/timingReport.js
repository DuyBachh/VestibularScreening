/** @param {number[]} values */
function medianOf(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

/** @param {{frameTimesMs:number[], cues:{timeMs:number,position:number}[], eyeFrames?:{timeMs:number,leftX?:number,rightX?:number}[], visionTimesMs?:number[]}} capture */
export function summarizeTiming({ frameTimesMs, cues, eyeFrames = [], visionTimesMs = [] }) {
  if (frameTimesMs.length < 2 || frameTimesMs.some((time, index) =>
    !Number.isFinite(time) || (index > 0 && time <= frameTimesMs[index - 1]))) return null;
  const gaps = frameTimesMs.slice(1).map((time, index) => time - frameTimesMs[index]);
  const median = medianOf(gaps);
  if (!median) return null;
  const validTimes = new Set(frameTimesMs);
  const both = new Set(eyeFrames.filter(frame => validTimes.has(frame.timeMs)
    && frame.leftX !== undefined && frame.leftX >= 0 && frame.leftX <= 1
    && frame.rightX !== undefined && frame.rightX >= 0 && frame.rightX <= 1).map(frame => frame.timeMs));
  return {
    frames: frameTimesMs.length,
    fps: 1000 / median,
    maxGapMs: Math.max(...gaps),
    cuesInRecording: cues.filter(cue => cue.timeMs >= frameTimesMs[0] && cue.timeMs <= frameTimesMs[frameTimesMs.length - 1]).length,
    cues: cues.length,
    bothEyes: both.size,
    visionMedianMs: medianOf(visionTimesMs.filter(value => Number.isFinite(value) && value >= 0)),
  };
}
