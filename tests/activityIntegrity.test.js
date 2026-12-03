import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkActivitySnapshot } from '../src/services/activityIntegrity.js';

const hash = async value => createHash('sha256').update(value).digest('hex');
const first = { id: 4, owner_id: 'owner-1', event: 'signed_in', category: 'account', target_id: '', occurred_at: '2026-12-01T00:00:00Z' };
const second = { ...first, id: 7, event: 'signed_out', occurred_at: '2026-12-01T00:02:00Z' };

test('audit verifies the saved prefix and advances the reference when new events are appended', async () => {
  const baseline = await checkActivitySnapshot([first], null, hash);
  assert.equal(baseline.status, 'created');
  const appended = await checkActivitySnapshot([first, second], baseline.checkpoint, hash);
  assert.equal(appended.status, 'verified');
  assert.equal(JSON.parse(appended.checkpoint).lastId, second.id);
  assert.deepEqual(await checkActivitySnapshot([first, second], appended.checkpoint, hash), { status: 'verified', checkpoint: null });
});

test('an edited, deleted, or inserted historical event leaves the reference untouched', async () => {
  const baseline = await checkActivitySnapshot([first, second], null, hash);
  const modification = [
    [{ ...first, occurred_at: second.occurred_at }, second],
    [first],
    [first, { ...first, id: 6 }, second],
    [],
  ];
  for (const rows of modification) {
    assert.deepEqual(await checkActivitySnapshot(rows, baseline.checkpoint, hash), { status: 'changed', checkpoint: null });
  }
  await assert.rejects(checkActivitySnapshot([first], '{"lastId":4,"digest":""}', hash));
});
