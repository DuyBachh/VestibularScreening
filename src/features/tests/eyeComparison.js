import { eyeResultMetrics, readEyeResult } from './eyeResult.js';
import { formatNpcDistance, readNpcResult } from './npcResult.js';
import { t } from '../language/language.js';

/** @template {{id: string, ended_at: string}} T @param {T[]} history @param {T} earlier @param {T} later */
export function comparisonTimeline(history, earlier, later) {
  const unique = new Map([...history, earlier, later].map(session => [session.id, session]));
  return [...unique.values()].sort((a, b) => Date.parse(a.ended_at) - Date.parse(b.ended_at) || a.id.localeCompare(b.id));
}

/** @param {import('../../services/sessionRepository').SessionRecord[]} sessions @param {string} language */
export function compareEyeMetrics(sessions, language) {
  const catalog = new Map();
  const values = new Map(sessions.map(session => {
    const result = session.status === 'completed' ? readEyeResult(session.eye_result) : null;
    const npc = session.status === 'completed' && session.test_id === 'npc' ? readNpcResult(session.npc_result) : null;
    const metrics = npc ? [
      { key: 'npcBreak', label: t('Điểm mất hội tụ (cm)', [], language), value: npc.near, display: `${formatNpcDistance(npc.near, language)} cm` },
      { key: 'npcRecovery', label: t('Điểm hồi phục (cm)', [], language), value: npc.recovery, display: `${formatNpcDistance(npc.recovery, language)} cm` },
    ] : result ? eyeResultMetrics(result, language, session.test_id) : [];
    for (const metric of metrics) if (metric.value !== null) catalog.set(metric.key, metric.label);
    return [session.id, new Map(metrics.filter(metric => metric.value !== null).map(metric => [metric.key, metric]))];
  }));
  return { catalog: [...catalog.entries()], values };
}
