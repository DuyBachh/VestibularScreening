import { eyeMeasurementUnit, eyeResultMetrics, eyeRetakeReason } from './eyeResult.js';
import { t } from '../language/language.js';

/** @typedef {{test: string, metric: string, unit: string, min: number, max: number}} Range */
/** @typedef {{id: string, name: string, source: string, ranges: Range[]}} ReferenceGroup */

/** @param {string|undefined} input @returns {ReferenceGroup[]} */
export function readReferenceGroups(input) {
  if (!input || input.length > 40000) return [];
  try {
    const values = JSON.parse(input);
    if (!Array.isArray(values)) return [];
    const ids = new Set();
    for (const group of values) {
      if (!group || typeof group.id !== 'string' || !/^[a-z0-9_-]{1,50}$/i.test(group.id) || ids.has(group.id) ||
          typeof group.name !== 'string' || !group.name.trim() || typeof group.source !== 'string' || !group.source.trim() ||
          !Array.isArray(group.ranges) || group.ranges.length === 0) return [];
      ids.add(group.id);
      const keys = new Set();
      for (const range of group.ranges) {
        if (!range || typeof range.test !== 'string' || typeof range.metric !== 'string' || typeof range.unit !== 'string' ||
            eyeMeasurementUnit(range.metric) !== range.unit ||
            !Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min > range.max) return [];
        const key = JSON.stringify([range.test, range.metric]);
        if (keys.has(key)) return [];
        keys.add(key);
      }
    }
    return values;
  } catch { return []; }
}

/** @param {number|null} value @param {Range} range */
export function compareWithReference(value, range) {
  if (value === null || !Number.isFinite(value)) return 'missing';
  return value >= range.min && value <= range.max ? 'within' : 'outside';
}

export const referenceGroups = readReferenceGroups(process.env.EXPO_PUBLIC_EYE_REFERENCE_GROUPS);

/** @param {import('./eyeResult.js').EyeResult|null} result @param {string} testId @param {string} language @param {ReferenceGroup|undefined} group */
export function referenceComparisonRows(result, testId, language, group) {
  if (!group || !result || testId === 'video-review' || eyeRetakeReason(result, testId)) return [];
  const ranges = group.ranges.filter(range => range.test === testId);
  if (!ranges.length) return [];
  return eyeResultMetrics(result, language, testId).flatMap(metric => {
    const range = ranges.find(candidate => candidate.metric === metric.key);
    if (!range) return [];
    const status = compareWithReference(metric.value, range);
    const interval = `${range.min}–${range.max}${range.unit ? ` ${range.unit}` : ''}`;
    const assessment = t(status === 'within' ? 'Trong khoảng tham chiếu' : status === 'outside' ? 'Ngoài khoảng tham chiếu' : 'Chưa đo được', [], language);
    return [{ key: metric.key, label: metric.label, interval, status, assessment }];
  });
}
