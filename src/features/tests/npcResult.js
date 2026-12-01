/** @typedef {{near: number, recovery: number, source?: 'camera'}} NpcResult */
export const NPC_NAME = 'Near Point of Convergence';

/** @param {unknown} input @returns {NpcResult|null} */
export function readNpcResult(input) {
  if (typeof input === 'string') {
    if (input.length > 128) return null;
    try { input = JSON.parse(input); } catch { return null; }
  }
  if (!input || typeof input !== 'object') return null;
  const { near, recovery, source } = /** @type {NpcResult} */ (input);
  if (!Number.isFinite(near) || !Number.isFinite(recovery) || near <= 0 || recovery < near) return null;
  if (source === 'camera') {
    return near >= 3 && recovery <= 60 ? { near, recovery, source } : null;
  }
  return { near, recovery };
}

/** @param {number} value @param {string} language */
export function formatNpcDistance(value, language) {
  return new Intl.NumberFormat(language === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 3 }).format(value);
}
