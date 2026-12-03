/** Anti-Saccade uses side cues only; the initial center is a preparation point.
 * @param {string} id @param {number} previous @param {number} random */
export function nextSaccadeCue(id, previous, random) {
  // Horizontal Saccades follows the documented order; only the dwell time varies.
  if (id === 'horizontal-saccades' || id === 'vertical-saccades') {
    if (previous === -1) return 1;
    return previous === 1 ? 0 : -1;
  }
  const choices = (id === 'anti-saccade' ? [-1, 1] : [-1, 0, 1]).filter((value) => value !== previous);
  const index = Math.min(choices.length - 1, Math.max(0, Math.floor((Number.isFinite(random) ? random : 0) * choices.length)));
  return choices[index];
}

/** @param {string} id @param {number} position @param {number} random */
export function saccadeDwellMs(id, position, random) {
  return (id === 'anti-saccade' && position === 0 ? 650 : 1150) + random * 450;
}
