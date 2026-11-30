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

const points = { center: [50, 50], left: [15, 50], right: [85, 50], up: [50, 15], down: [50, 85] };
const gaze = ['center', 'left', 'right', 'up', 'down'];

export function stimulusAt(id, elapsed, sequence = []) {
  const duration = id === 'anti-saccade' ? 45000 : 60000;
  if (elapsed >= duration) return null;
  if (id === 'smooth-pursuit') return { x: 15 + 70 * (1 - Math.abs((elapsed % 6000) / 3000 - 1)), y: 50, leg: Math.floor(elapsed / 3000) };
  if (id === 'okn') return { stripes: OKN_SPEED_PX_S * (elapsed <= OKN_REVERSAL_MS ? elapsed : duration - elapsed) / 1000, phase: elapsed < OKN_REVERSAL_MS ? 0 : 1 };
  const cue = id === 'gaze-evoked' ? Math.floor(elapsed / 12000) : sequence.findLastIndex(event => event.start <= elapsed);
  const position = id === 'gaze-evoked' ? gaze[cue] : sequence[cue]?.position ?? 'center';
  const [x, y] = points[position];
  return { x, y, cue, position };
}
