import { t } from '../language/language.js';
/** @type {Record<string, string>} */
const titles = {
  'okn': 'Quan sát các dải chuyển động',
  'gaze-evoked': 'Giữ ánh nhìn tại các vị trí',
  'anti-saccade': 'Nhìn về phía đối diện chấm',
  'smooth-pursuit': 'Nhìn theo chấm di chuyển',
  'horizontal-saccades': 'Nhìn nhanh tới chấm mới',
  'vertical-saccades': 'Nhìn nhanh theo chiều dọc',
};
/** @param {string} id */
export function testInstructionTitle(id) {
  return t(Object.hasOwn(titles, id) ? titles[id] : "Bài kiểm tra");
}
