export const protocols = {
  'smooth-pursuit': ['Smooth Pursuit', 'Nhìn theo chấm chuyển động liên tục.', 'Follow the moving dot continuously.'],
  'horizontal-saccades': ['Horizontal Saccades', 'Nhìn nhanh và chính xác về phía chấm.', 'Look toward the dot quickly and accurately.'],
  'vertical-saccades': ['Vertical Saccades', 'Nhìn nhanh theo chấm trên, giữa và dưới.', 'Look quickly toward the upper, center and lower targets.'],
  'anti-saccade': ['Anti-Saccade', 'Nhìn về phía đối diện với chấm.', 'Look in the opposite direction from the dot.'],
  'gaze-evoked': ['Gaze-Evoked Nystagmus', 'Giữ mắt ở chấm cho đến khi chấm đổi vị trí.', 'Hold your gaze on the dot until it moves.'],
  okn: ['Optokinetic Nystagmus', 'Quan sát tự nhiên các dải đang dịch chuyển.', 'Watch the moving stripes naturally.'],
};

export const OKN_SPEED_PX_S = 30;
export const OKN_REVERSAL_MS = 30000;
const outerTarget = 15;
const pursuitLegMs = 3000;

export function cueSequence(id, random = Math.random) {
  const axis = id === 'vertical-saccades' ? ['up', 'down', 'center'] : ['left', 'right', 'center'];
  const cues = [];
  for (let start = 0; start < (id === 'anti-saccade' ? 45000 : 60000);) {
    const fixation = id === 'anti-saccade' && cues.length % 2 === 0;
    const position = id === 'anti-saccade' ? fixation ? 'center' : random() < .5 ? 'left' : 'right' : axis[cues.length % axis.length];
    cues.push({ start, position });
    start += fixation ? 650 + random() * 450 : 1150 + random() * 450;
  }
  return cues;
}

const points = { center: [50, 50], left: [outerTarget, 50], right: [100 - outerTarget, 50], up: [50, outerTarget], down: [50, 100 - outerTarget] };
const gaze = ['center', 'left', 'right', 'up', 'down'];

// Target geometry comes from the measured screen and viewing distance.
export function stimulusGeometryMetrics(id, geometry, widthPx, verticalGeometry) {
  const degrees = radians => radians * 180 / Math.PI;
  const round = value => Math.round(value * 100) / 100;
  const amplitude = ({ size, distance }) => degrees(Math.atan(size * (50 - outerTarget) / (100 * distance)));
  const metrics = {};
  if (id === 'okn') {
    if (geometry && widthPx > 0) {
      metrics.stimulusOknCenterSpeed = round(degrees(OKN_SPEED_PX_S * geometry.size / (widthPx * geometry.distance)));
    }
    return metrics;
  }
  if (id === 'vertical-saccades') {
    if (geometry) metrics.stimulusVerticalAmplitude = round(amplitude(geometry));
    return metrics;
  }
  if (geometry) {
    metrics.stimulusHorizontalAmplitude = round(amplitude(geometry));
    if (id === 'smooth-pursuit') metrics.stimulusPursuitSpeed = round(2 * amplitude(geometry) * 1000 / pursuitLegMs);
  }
  if (id === 'gaze-evoked' && verticalGeometry) metrics.stimulusVerticalAmplitude = round(amplitude(verticalGeometry));
  return metrics;
}

export function stimulusAt(id, elapsed, sequence = []) {
  const duration = id === 'anti-saccade' ? 45000 : 60000;
  if (elapsed >= duration) return null;
  if (id === 'smooth-pursuit') return {
    x: outerTarget + (100 - 2 * outerTarget) * (1 - Math.abs((elapsed % (2 * pursuitLegMs)) / pursuitLegMs - 1)),
    y: 50, leg: Math.floor(elapsed / pursuitLegMs),
  };
  if (id === 'okn') return { stripes: OKN_SPEED_PX_S * (elapsed <= OKN_REVERSAL_MS ? elapsed : duration - elapsed) / 1000, phase: elapsed < OKN_REVERSAL_MS ? 0 : 1 };
  const cue = id === 'gaze-evoked' ? Math.floor(elapsed / 12000) : sequence.findLastIndex(event => event.start <= elapsed);
  const position = id === 'gaze-evoked' ? gaze[cue] : sequence[cue]?.position ?? 'center';
  const [x, y] = points[position];
  return { x, y, cue, position };
}
