/** @typedef {{timeMs:number,leftX?:number,rightX?:number,brightness?:number,faceX?:number,faceY?:number}} LiveEyeFrame */

/** @param {number | undefined} value @returns {value is number} */
function unit(value) { return value !== undefined && value >= 0 && value <= 1; }

/** Heuristics for the engineering probe, using the last 500 ms on the capture clock.
 * @param {{nowMs:number,frames:LiveEyeFrame[]}} capture */
export function liveEyeQuality({ nowMs, frames }) {
  const recent = frames.filter(frame => frame.timeMs <= nowMs && frame.timeMs >= nowMs - 500);
  const current = recent[recent.length - 1];
  if (!current || nowMs - current.timeMs > 200) return null;
  const both = recent.filter(frame => unit(frame.leftX) && unit(frame.rightX));
  const coverage = both.length / recent.length;
  const lighting = recent.filter(frame => unit(frame.brightness));
  const dark = lighting.length >= 4 && lighting.filter(frame => Number(frame.brightness) < 0.18).length / lighting.length >= 0.75;
  const face = recent.find(frame => unit(frame.faceX) && unit(frame.faceY));
  const moving = Boolean(face && recent.some(frame => unit(frame.faceX) && unit(frame.faceY) &&
    Math.hypot(frame.faceX - Number(face.faceX), frame.faceY - Number(face.faceY)) > 0.04));
  const stable = both.length >= 8 && coverage >= 0.8 && !dark && !moving;
  return { coverage, dark, moving, stable, left: unit(current.leftX) ? current.leftX : null, right: unit(current.rightX) ? current.rightX : null };
}
