import { t as translate, genderLabel } from '../language/language.js';
import { testCatalog } from './catalog.js';
import { normalizeReportBranding } from '../auth/reportBranding.js';
import { eyeMeasurementCompleteness, eyePlotSegments, eyeResultRows, readEyeResult } from './eyeResult.js';
import { formatNpcDistance, NPC_NAME, readNpcResult } from './npcResult.js';
import { readReferenceGroups, referenceComparisonRows, referenceDetails } from './referenceRanges.js';

/** @param {unknown} value */
export function escapeReportText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
}

/** @param {unknown} error */
export function isPrintCancellation(error) {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String(error.code) : '';
  const message = 'message' in error ? String(error.message) : '';
  return ['ERR_PRINT_INCOMPLETE', 'ERR_PICKER_CANCELED'].includes(code) || message === 'Printing did not complete';
}
/** @param {string} value @param {string} language */
function dateTime(value, language) {
  /** @param {string} source */
  const t = (source) => translate(source, [], language);
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(language === 'en' ? 'en-US' : 'vi-VN', { timeZoneName: 'short' }) : t("Không có thông tin");
}
/** @param {string} label @param {unknown} value */
function row(label, value) { return `<tr><th>${escapeReportText(label)}</th><td>${escapeReportText(value)}</td></tr>`; }

/** @param {import('./eyeResult.js').EyeResult|null} result @param {string} testId @param {string} language */
export function buildEyeReportRows(result, testId, language) {
  if (!result) return '';
  const completeness = eyeMeasurementCompleteness(result, testId);
  const summary = completeness ? row(translate('Chỉ số chính đo được', [], language), `${completeness.available}/${completeness.expected}`) : '';
  return summary + eyeResultRows(result, language, testId).map(([label, value]) => row(label, value)).join('');
}

/** @param {import('./eyeResult.js').EyeResult|null} result @param {string} testId @param {string} language */
export function buildEyeReferenceRows(result, testId, language) {
  if (!result || testId === 'video-review') return '';
  const [group] = readReferenceGroups(result.reference);
  const comparisons = referenceComparisonRows(result, testId, language, group);
  const label = translate('Đối chiếu theo nhóm đã chọn', [], language);
  return (group ? row(label, referenceDetails(group)) : '') + (comparisons.length
    ? comparisons.map(comparison => row(comparison.label, `${comparison.interval} · ${comparison.assessment}`)).join('')
    : row(label, translate('Chưa đủ dữ liệu tham chiếu', [], language)));
}

/** @param {import('./eyeResult.js').EyeResult|null} result @param {number} elapsedMs @param {string} language */
export function buildEyeReportPlot(result, elapsedMs, language) {
  if (!result?.trace?.length || elapsedMs <= 0) return '';
  const plot = eyePlotSegments(result.trace, elapsedMs).map((segments, axis) => {
    const color = axis === 0 ? '#164e63' : '#b45309';
    return segments.map(segment => segment.length === 1
      ? `<circle cx="${(segment[0].x * 500).toFixed(2)}" cy="${(segment[0].y * 120).toFixed(2)}" r="2" fill="${color}"/>`
      : `<polyline fill="none" stroke="${color}" stroke-width="1.5" points="${segment.map(point => `${(point.x * 500).toFixed(2)},${(point.y * 120).toFixed(2)}`).join(' ')}"/>`).join('');
  }).join('');
  const local = (/** @type {string} */ label) => escapeReportText(translate(label, [], language));
  return `<div style="break-inside:avoid"><h3>${local('Vị trí mắt theo thời gian')}</h3><p>${local('Xanh đậm · Ngang    Cam · Dọc')}</p>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 140" style="width:100%"><rect width="500" height="120" fill="#edf4f7"/><path d="M 0 60 H 500" stroke="#ccdbe6"/>${plot}<text x="0" y="136" font-size="11">0 s</text><text x="500" y="136" text-anchor="end" font-size="11">${elapsedMs / 1000} s</text></svg>
  <p>${local('Vị trí chuẩn hóa theo ảnh camera. Khoảng trống là đoạn thiếu mẫu.')}</p></div>`;
}

/** @param {import('../../services/sessionRepository').SessionRecord} session
 * @param {import('../../services/patientDatabase').PatientRecord | null} patient
 * @param {Date} generatedAt
 * @param {import('../auth/reportBranding.js').ReportBranding} branding
 * @param {string} language */
export function buildSessionReport(session, patient = null, generatedAt = new Date(), branding = {}, language = 'vi') {
  /** @param {string} source @param {unknown[]} [args] */
  const t = (source, args = []) => translate(source, args, language);
  const reporter = normalizeReportBranding(branding);
  const npc = session.test_id === 'npc' ? readNpcResult(session.npc_result) : null;
  const imported = session.test_id === 'video-review';
  const name = session.test_id === 'npc' ? NPC_NAME : imported ? t('Phân tích video đã quay') : testCatalog.find((test) => test.id === session.test_id)?.name || session.test_id;
  const camera = session.camera_status === 'not_used' ? t("Không ghi video trong lượt này.")
    : session.camera_status === 'error' ? t("Có lỗi ghi hoặc xóa camera. Không xác nhận ghi hình thành công.")
      : t("Đã ghi và xóa {0} đoạn video tạm.", [session.deleted_segments]);
  const birth = patient?.birth_date ? patient.birth_date.split('-').reverse().join('/') : t("Chưa cung cấp");
  const eyeResult = readEyeResult(session.eye_result);
  return `<!DOCTYPE html><html lang="${language === 'en' ? 'en' : 'vi'}"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
  <title>${escapeReportText(t("Báo cáo lượt kiểm tra mô phỏng"))}</title><style>
  @page { size: A4; margin: 18mm; }
  * { box-sizing: border-box; } body { margin: 0; color: #102A43; font: 11pt/1.5 Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .brand { color: #164E63; font-size: 9pt; font-weight: bold; letter-spacing: 1px; }
  .logo { display: block; max-width: 140px; height: 64px; object-fit: contain; object-position: left; margin-bottom: 12px; }
  h1 { font-size: 23pt; line-height: 1.2; margin: 8px 0 12px; } h2 { font-size: 13pt; color: #164E63; margin: 20px 0 8px; break-after: avoid; }
  .notice { background: #E6F0F5; border-left: 4px solid #164E63; padding: 12px; margin: 12px 0 18px; }
  table { border-collapse: collapse; width: 100%; table-layout: fixed; } th, td { padding: 8px 10px; border-bottom: 1px solid #CFD9E3; text-align: left; vertical-align: top; overflow-wrap: anywhere; word-wrap: break-word; }
  th { width: 32%; font-weight: normal; color: #334E68; } tr { break-inside: avoid; }
  .notes { white-space: pre-wrap; overflow-wrap: anywhere; word-wrap: break-word; border: 1px solid #CFD9E3; border-radius: 8px; padding: 12px; }
  .footer { margin-top: 24px; border-top: 1px solid #829AB1; padding-top: 10px; font-size: 9pt; color: #334E68; overflow-wrap: anywhere; }
  </style></head><body>
  ${reporter.logoData ? `<img class="logo" alt="${escapeReportText(t('Logo cơ sở'))}" src="${reporter.logoData}">` : ''}
  <div class="brand">VESTIBULAR SCREENING</div><h1>${escapeReportText(t("Báo cáo lượt kiểm tra"))}</h1>
  <div class="notice"><strong>${escapeReportText(t("MÔ PHỎNG HỌC TẬP - KHÔNG DÙNG CHẨN ĐOÁN"))}</strong><br>${escapeReportText(npc ? t(npc.source === 'camera' ? 'Khoảng cách ước tính bằng camera' : 'Kết quả ghi bằng thước') : imported ? t('Số liệu lấy từ các khung video đã quay. Chưa có mốc mục tiêu để tính độ trễ hoặc gain.') : eyeResult ? t('Số liệu ước tính từ camera trong Expo Go.') : t("Thông tin lượt chạy thực tế của nguyên mẫu. Không có đo lường chuyển động mắt hoặc kết luận bình thường/bất thường."))}</div>
  <h2>${escapeReportText(t("1. Hồ sơ bệnh nhân"))}</h2><table>
  ${row(t("Họ và tên"), session.patient_id ? session.patient_name || t("Không có thông tin") : t("Không gắn hồ sơ"))}
  ${row(t("Mã bệnh nhân"), session.patient_code || t("Không áp dụng"))}
  ${session.patient_id ? row(t("Ngày sinh"), birth) + row(t("Giới tính"), patient?.gender ? genderLabel(patient.gender, language) : t("Chưa cung cấp")) : ''}
  </table><h2>${escapeReportText(t("2. Thông tin lượt chạy"))}</h2><table>
  ${row(t("Bài kiểm tra"), name)}${npc ? row(t('Điểm mất hội tụ (cm)'), formatNpcDistance(npc.near, language)) + row(t('Điểm hồi phục (cm)'), formatNpcDistance(npc.recovery, language)) + row(t('Kết thúc phiên'), dateTime(session.ended_at, language)) : `
  ${row(t("Trạng thái"), session.status === 'completed' ? eyeResult ? t('Đã hoàn tất') : t("Hoàn tất bài mô phỏng") : t("Đã hủy"))}
  ${imported ? row(t('Thời lượng video'), `${session.elapsed_ms / 1000} s`) : row(t("Thời gian thực hiện"), t("{0} giây (không tính chuẩn bị/tạm dừng)", [Math.round(session.elapsed_ms / 1000)]))}
  ${row(t("Bắt đầu phiên"), dateTime(session.started_at, language))}${row(t("Kết thúc phiên"), dateTime(session.ended_at, language))}
  ${imported ? '' : row(t('Mẫu thiết bị khi kiểm tra'), session.device_model || t('Không có thông tin')) + row('Camera', eyeResult ? t('Theo dõi mắt bằng camera') : camera)}
  ${buildEyeReportRows(eyeResult, session.test_id, language)}
  ${buildEyeReferenceRows(eyeResult, session.test_id, language)}`}
  </table>${buildEyeReportPlot(eyeResult, session.elapsed_ms, language)}
  <h2>${escapeReportText(t("3. Ghi chú đã lưu"))}</h2><div class="notes">${escapeReportText(session.notes || t("Không có ghi chú."))}</div>
  <h2>${escapeReportText(t("4. Người lập báo cáo"))}</h2><table>${row(t("Họ và tên"), reporter.fullName || t("Chưa cung cấp"))}${row(t("Chuyên khoa"), reporter.specialty || t("Chưa cung cấp"))}${row(t("Cơ sở làm việc"), reporter.workplace || t("Chưa cung cấp"))}</table>
  <div class="footer">${escapeReportText(t("Mã phiên:"))} ${escapeReportText(session.id)}<br>${escapeReportText(t("Tạo báo cáo:"))} ${escapeReportText(dateTime(generatedAt.toISOString(), language))}<br>
  ${escapeReportText(npc || eyeResult ? t('Báo cáo lưu số liệu tóm tắt của lượt đo.') : t("Hồ sơ và thông tin người lập hiển thị theo thông tin đã lưu hiện tại. Báo cáo không chứa video, trace đồng tử hoặc chỉ số mắt. Chỉ sử dụng dữ liệu bệnh nhân giả lập cho đồ án."))}</div>
  </body></html>`;
}
