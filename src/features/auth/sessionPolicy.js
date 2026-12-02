export const IDLE_TIMEOUT = 15 * 60 * 1000;

/** @param {number} lastActivity @param {number} now */
export function isSessionIdle(lastActivity, now) {
  return !Number.isFinite(lastActivity) || lastActivity <= 0 || lastActivity > now || now - lastActivity >= IDLE_TIMEOUT;
}

/** @param {{user?: {id?: string}}|null} session @param {string|null} marker @param {string|null} activity @param {number} now */
export function restoredSessionAccess(session, marker, activity, now) {
  const lastActivity = Number(activity);
  const expired = !!session && isSessionIdle(lastActivity, now);
  const recovery = !expired && !!session?.user?.id && marker === `recovery:${session.user.id}`;
  return { lastActivity, expired, recovery, locked: expired || (marker !== null && !recovery) };
}
