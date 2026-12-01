import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWithReference, readReferenceGroups } from '../src/features/tests/referenceRanges.js';
import { buildEyeReferenceRows } from '../src/features/tests/sessionReport.js';

test('reference ranges require a source and the same units as the measurement', () => {
  const range = { test: 'horizontal-saccades', metric: 'meanLatency', unit: 'ms', min: 100, max: 200 };
  const group = { id: 'synthetic', name: 'Synthetic fixture', source: 'Unit test only', ranges: [range] };
  const read = value => readReferenceGroups(JSON.stringify(value));
  assert.deepEqual(read([group]), [group]);
  assert.deepEqual(read([{ ...group, source: '' }]), []);
  assert.deepEqual(read([{ ...group, ranges: [{ ...range, unit: 's' }] }]), []);
  assert.deepEqual(read([{ ...group, ranges: [range, range] }]), []);
  assert.equal(compareWithReference(100, range), 'within');
  assert.equal(compareWithReference(200, range), 'within');
  assert.equal(compareWithReference(201, range), 'outside');
  assert.equal(compareWithReference(null, range), 'missing');
});

test('PDF uses the selected group and source only for eligible eye measurements', () => {
  const result = { total: 100, valid: 90, latencyMs: null, validCues: 5, cues: 5, metrics: { meanLatency: 240 } };
  const group = { id: 'synthetic', name: 'Fixture <sample>', source: 'Unit test & report',
    ranges: [{ test: 'horizontal-saccades', metric: 'meanLatency', unit: 'ms', min: 100, max: 200 }] };
  const html = buildEyeReferenceRows(result, 'horizontal-saccades', 'en', group);
  assert.match(html, /Fixture &lt;sample&gt; · Unit test &amp; report/);
  assert.match(html, /100–200 ms · Outside reference range/);
  assert.equal(buildEyeReferenceRows({ ...result, valid: 50 }, 'horizontal-saccades', 'en', group), '');
  assert.equal(buildEyeReferenceRows(result, 'vertical-saccades', 'en', group), '');
  assert.equal(buildEyeReferenceRows(result, 'horizontal-saccades', 'en'), '');
});
