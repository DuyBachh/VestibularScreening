/** @typedef {import('./activityRepository').ActivityEvent} ActivityEvent */
/** @typedef {{lastId: number, digest: string}} Checkpoint */

/** @param {ActivityEvent[]} rows @param {(value: string) => Promise<string>} hash */
function digestRows(rows, hash) {
  return hash(JSON.stringify(rows.map(row => [row.id, row.owner_id, row.event, row.category, row.target_id, row.occurred_at])));
}

/** Detect changes to the checked prefix before extending it to newer records.
 * @param {ActivityEvent[]} rows Sorted by ascending ID, from one SQLite read.
 * @param {string | null} previous
 * @param {(value: string) => Promise<string>} hash */
export async function checkActivitySnapshot(rows, previous, hash) {
  const lastId = rows.at(-1)?.id ?? 0;
  if (previous !== null) {
    /** @type {Checkpoint} */
    const saved = JSON.parse(previous);
    if (!saved || !Number.isSafeInteger(saved.lastId) || saved.lastId < 0 ||
        !/^[0-9a-f]{64}$/.test(saved.digest)) throw new Error('Invalid activity checkpoint');
    const prefix = rows.filter(row => row.id <= saved.lastId);
    if (await digestRows(prefix, hash) !== saved.digest) return { status: 'changed', checkpoint: null };
    if (lastId === saved.lastId) return { status: 'verified', checkpoint: null };
  }
  const checkpoint = JSON.stringify({ lastId, digest: await digestRows(rows, hash) });
  return { status: previous === null ? 'created' : 'verified', checkpoint };
}
