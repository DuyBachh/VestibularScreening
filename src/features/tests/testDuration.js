export const LEGACY_DURATION_MS = 30_000;
export const MAX_TEST_DURATION_MS = 60_000;

/** Nominal durations from the assignment for the six supported exercises.
 * @param {string} testId */
export function testDurationMs(testId) {
  return testId === 'anti-saccade' ? 45_000 : MAX_TEST_DURATION_MS;
}

/** @param {string} testId @param {number | undefined} plannedMs */
export function isSupportedDuration(testId, plannedMs) {
  return plannedMs === LEGACY_DURATION_MS || plannedMs === testDurationMs(testId);
}

/** @param {number} elapsedMs @param {string} status @param {number} plannedMs */
export function fitsRunDuration(elapsedMs, status, plannedMs) {
  return Number.isInteger(elapsedMs) && elapsedMs >= 0 && elapsedMs <= plannedMs
    && (status !== 'completed' || elapsedMs === plannedMs);
}
