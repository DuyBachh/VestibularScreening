import { cameraQuality } from './quality.mjs?v=14';
import { angularCalibration, calibrationIssue, calibrationPoint, calibrationPositions, chooseVerticalEye, eyePosition, measuredGeometry } from './calibration.mjs?v=8';
import { cueSequence, OKN_REVERSAL_MS, OKN_SPEED_PX_S, protocols, stimulusAt, stimulusGeometryMetrics } from './protocol.mjs?v=5';
import { angularPursuitSpeed, countCatchUpSaccades, gazeMetrics, oknMetrics, pursuitMetrics, scoreTransition, transitionMetrics } from './metrics.mjs?v=11';
import { createReplay } from './replay.mjs?v=12';
import { setupVideoReview } from './videoReview.mjs?v=15';
import { setupNpcAssist } from './npcAssist.mjs?v=20';

const version = '0.10.21';
const runtime = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}`;
const modelAssetPath = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function openDetector() {
  const offline = globalThis.offlineEyeAssets;
  const { FaceLandmarker, FilesetResolver } = offline?.vision ?? await import(`${runtime}/vision_bundle.mjs`);
  const files = offline ? offline.files() : await FilesetResolver.forVisionTasks(`${runtime}/wasm`);
  return FaceLandmarker.createFromOptions(files, {
    baseOptions: { ...(offline ? { modelAssetBuffer: offline.model() } : { modelAssetPath }), delegate: 'CPU' },
    runningMode: 'VIDEO', numFaces: 1,
  });
}
const video = document.querySelector('#video');
const canvas = document.querySelector('#overlay');
const drawing = canvas.getContext('2d');
const target = document.querySelector('#target');
const stimulus = document.querySelector('#stimulus');
const stripes = document.querySelector('#stripes');
const pause = document.querySelector('#pause');
const preview = document.querySelector('#preview');
const steps = document.querySelector('#steps');
const progress = document.querySelector('#progress');
const status = document.querySelector('#status');
const quality = document.querySelector('#quality');
const calibrate = document.querySelector('#calibrate');
const calibrationStatus = document.querySelector('#calibration-status');
const start = document.querySelector('#start');
const stop = document.querySelector('#stop');
const angleSetup = document.querySelector('#angle-setup');
const distanceInput = document.querySelector('#view-distance');
const widthInput = document.querySelector('#target-width');
const heightInput = document.querySelector('#target-height');
const english = new URLSearchParams(location.search).get('lang') === 'en';
const copy = (vi, en) => english ? en : vi;
document.querySelector('#preview-label').textContent = copy(
  'Hiện hình camera trong lúc đo (tùy chọn)', 'Show the camera preview during tracking (optional)',
);
const previewChoice = document.querySelector('#keep-preview');
previewChoice.addEventListener('change', () => {
  document.querySelector('main').toggleAttribute('data-keep-preview', previewChoice.checked);
});
document.querySelector('#options-label').textContent = copy('Tùy chọn camera', 'Camera options');
const replayChoice = document.querySelector('#replay-choice');
const recordReplay = document.querySelector('#record-replay');
const replayDone = document.querySelector('#replay-done');
const replay = createReplay({
  panel: document.querySelector('#replay'), main: document.querySelector('main'),
  video: document.querySelector('#replay-video'), overlay: document.querySelector('#replay-overlay'),
  status: document.querySelector('#replay-status'), next: replayDone, copy,
  play: document.querySelector('#replay-play'), seek: document.querySelector('#replay-seek'),
});
replayChoice.hidden = !replay.supported;
document.querySelector('#record-label').textContent = copy('Quay không tiếng để xem chậm ngay sau lượt đo (tùy chọn).', 'Record without sound for immediate slow-motion review (optional).');
document.querySelector('#replay-title').textContent = copy('Xem chậm chuyển động mắt', 'Review eye movement in slow motion');
replayDone.textContent = copy('Xóa video và xem kết quả', 'Discard video and view results');
const requested = new URLSearchParams(location.search).get('test');
const test = Object.hasOwn(protocols, requested) ? requested : 'horizontal-saccades';
const [name, vi, en] = protocols[test];
const anti = test === 'anti-saccade';
const verticalTest = test === 'vertical-saccades';
const gaze = test === 'gaze-evoked';
const needsVertical = verticalTest || gaze;
const transitions = anti || verticalTest || test === 'horizontal-saccades';
const supportsAngle = transitions || test === 'smooth-pursuit' || test === 'okn' || gaze;
const positions = [...calibrationPositions, verticalTest ? 'check-down' : 'check', ...(gaze ? ['check-down'] : [])];
const isVerticalCheck = index => positions[index] === 'check-down';
const stimulusSize = () => verticalTest ? stimulus.clientHeight : stimulus.clientWidth;
angleSetup.dataset.axis = verticalTest ? 'vertical' : 'horizontal';
angleSetup.hidden = !supportsAngle;
document.querySelector('#angle-title').textContent = copy('Hiệu chỉnh theo độ (tùy chọn)', 'Calibrate in degrees (optional)');
document.querySelector('#height-field').hidden = !gaze;
document.querySelector('#vertical-ruler').hidden = !gaze;
document.querySelector('#height-label').textContent = copy('Chiều cao vạch dọc (cm)', 'Vertical line height (cm)');
document.querySelector('#angle-help').textContent = gaze ? copy(
  'Giữ điện thoại cố định. Dùng thước đo khoảng cách mắt–màn hình, chiều dài vạch ngang và chiều cao vạch dọc. Có thể để trống cả ba để đo theo ảnh.',
  'Keep the phone fixed. Measure the viewing distance, horizontal line width and vertical line height. Leave all three fields blank for image-space results.',
) : verticalTest ? copy(
  'Đặt điện thoại cố định. Đo khoảng cách mắt đến màn hình và chiều cao vạch dọc bên dưới bằng thước. Để trống cả hai ô nếu muốn đo theo tỷ lệ ảnh.',
  'Keep the phone fixed. Use a ruler to measure the viewing distance and the height of the vertical line below. Leave both fields blank for image-space results.',
) : copy(
  'Đặt điện thoại cố định, đo khoảng cách từ mắt đến màn hình. Dùng thước đo chiều dài vạch bên dưới trên màn hình. Để trống cả hai ô nếu muốn đo theo tỷ lệ ảnh.',
  'Keep the phone fixed. Measure eye-to-screen distance, then use a ruler to measure the line below on the screen. Leave both fields blank for image-space results.',
);
document.querySelector('#distance-label').textContent = copy('Khoảng cách mắt (cm)', 'Viewing distance (cm)');
document.querySelector('#width-label').textContent = verticalTest ? copy('Chiều cao vạch (cm)', 'Line height (cm)')
  : copy('Chiều dài vạch (cm)', 'Line width (cm)');
const lightCanvas = document.createElement('canvas');
lightCanvas.width = lightCanvas.height = 16;
const lightContext = lightCanvas.getContext('2d', { willReadFrequently: true });

document.documentElement.lang = english ? 'en' : 'vi';
document.querySelector('#title').textContent = name;
document.querySelector('#intro').textContent = copy(vi, en);
start.textContent = copy('Bật camera trước', 'Start front camera');
stop.textContent = copy('Dừng camera', 'Stop camera');
steps.setAttribute('aria-label', copy('Tiến trình bài kiểm tra', 'Test progress'));
progress.setAttribute('aria-label', copy('Tiến độ hiệu chỉnh', 'Calibration progress'));
const stepLabels = [copy('Chuẩn bị', 'Prepare'), copy('Hiệu chỉnh', 'Calibrate'), copy('Đo mắt', 'Measure')];
for (const [index, step] of [...steps.children].entries()) step.textContent = stepLabels[index];
function setStep(active) {
  document.querySelector('main').dataset.step = String(active);
  if (active === 1 && !stimulus.hidden) window.scrollTo(0, 0);
  for (const [index, step] of [...steps.children].entries()) {
    if (index === active) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
  }
}
const idle = copy('Đặt điện thoại ngang tầm mắt, hướng mặt về phía có ánh sáng và bật camera trước.', 'Place your phone at eye level, face the light and start the front camera.');
status.textContent = idle;

let stream;
let detector;
let request;
let generation = 0;
let measuring = false;
let lastPhoneMotionAt = -Infinity;
window.updatePhoneMotion = moving => {
  lastPhoneMotionAt = moving === true ? performance.now() : -Infinity;
};

function postCameraMessage(payload) {
  window.ReactNativeWebView?.postMessage(JSON.stringify({ ...payload, test }));
}

function closeCamera(message = idle, keepReplay = false) {
  if (measuring) postCameraMessage({ type: 'eye-run-cancelled' });
  measuring = false;
  if (stream) postCameraMessage({ type: 'eye-camera-inactive' });
  lastPhoneMotionAt = -Infinity;
  if (!keepReplay) replay.dispose();
  replayChoice.hidden = !replay.supported;
  recordReplay.disabled = false;
  recordReplay.checked = false;
  generation++;
  cancelAnimationFrame(request);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  video.srcObject = null;
  detector?.close();
  detector = undefined;
  drawing?.clearRect(0, 0, canvas.width, canvas.height);
  start.hidden = false;
  start.disabled = false;
  stop.hidden = true;
  stop.textContent = copy('Dừng camera', 'Stop camera');
  preview.hidden = true;
  progress.hidden = true;
  setStep(0);
  angleSetup.hidden = !supportsAngle;
  status.hidden = false;
  target.hidden = true;
  stimulus.hidden = true;
  stripes.hidden = true;
  target.removeAttribute('style');
  pause.hidden = true;
  pause.onclick = null;
  quality.hidden = true;
  calibrate.hidden = true;
  calibrate.onclick = null;
  calibrationStatus.hidden = true;
  delete calibrationStatus.dataset.elapsedMs;
  status.textContent = message;
}

function sampleLight() {
  if (!lightContext) return undefined;
  const { videoWidth: width, videoHeight: height } = video;
  let data;
  try {
    lightContext.drawImage(video, width / 4, height / 4, width / 2, height / 2, 0, 0, 16, 16);
    ({ data } = lightContext.getImageData(0, 0, 16, 16));
  } catch {
    return undefined;
  }
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
  return total / (16 * 16 * 255);
}

// The app calls this on blur or when returning from the background.
window.stopEyeTracking = closeCamera;
addEventListener('pagehide', () => closeCamera());
document.addEventListener('visibilitychange', () => { if (document.hidden) closeCamera(); });
stop.addEventListener('click', () => closeCamera());

function iris(landmarks, indices, color) {
  const ring = indices.map(index => landmarks?.[index]);
  if (ring.some(point => !point || !(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1))) return null;
  const x = ring.reduce((sum, point) => sum + point.x, 0) / ring.length;
  const y = ring.reduce((sum, point) => sum + point.y, 0) / ring.length;
  drawing.strokeStyle = color;
  drawing.lineWidth = 3;
  drawing.beginPath();
  drawing.arc(x * canvas.width, y * canvas.height, 6, 0, Math.PI * 2);
  drawing.stroke();
  return { x, y, color };
}

start.addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getUserMedia || !drawing) {
    status.textContent = copy('Camera chưa sẵn sàng. Kiểm tra quyền Camera rồi thử lại.', 'Camera is unavailable. Check camera permission and try again.');
    return;
  }
  const current = ++generation;
  start.disabled = true;
  stop.hidden = false;
  status.textContent = copy('Đang mở camera và tải mô hình…', 'Opening the camera and loading the model…');
  let phase = 'permission';
  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
    });
    if (current !== generation) { camera.getTracks().forEach(track => track.stop()); return; }
    stream = camera;
    video.srcObject = stream;
    camera.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
      if (current === generation) closeCamera();
    }, { once: true }));
    await video.play();
    if (current !== generation) return;
    phase = 'model';
    const task = await openDetector();
    if (current !== generation) { task.close(); return; }
    detector = task;
    postCameraMessage({ type: 'eye-camera-active' });
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    preview.hidden = false;
    status.textContent = copy('Đặt cả hai mắt trong khung. Nút hiệu chỉnh sẽ mở khi tín hiệu ổn định.', 'Keep both eyes in frame. Calibration will unlock when the signal is stable.');
    start.hidden = true;
    let last = -Infinity, lastMediaTime = -1, lastStatus = -Infinity;
    let processed = 0;
    let recent = [];
    let lastLight;
    let calibration;
    let retry;
    let measurement;
    function prepareVerticalAxis() {
      const eye = needsVertical ? chooseVerticalEye(calibration.eyePoints) : null;
      calibration.verticalEye = eye;
      calibration.centerY = undefined;
      if (eye === null) return;
      const values = calibration.eyePoints[eye];
      calibration.centerY = values.center.value;
      calibration.points.centerY = values.center.value;
      calibration.points.checkY = values['check-down']?.value;
      calibration.noise.centerY = values.center.noise;
      for (const direction of ['up', 'down']) {
        calibration.points[direction] = values[direction].value;
        calibration.noise[direction] = values[direction].noise;
      }
      calibration.gazePoints = { ...calibration.points, ...calibration.horizontalPoints[eye] };
    }
    const directions = [
      copy('Giữa', 'Center'), copy('Trái', 'Left'), copy('Phải', 'Right'),
      copy('Trên', 'Up'), copy('Dưới', 'Down'),
      verticalTest ? copy('Đối chứng dọc', 'Vertical check') : copy('Đối chứng ngang', 'Horizontal check'),
      copy('Đối chứng dọc', 'Vertical check'),
    ];
    function showCalibrationStep(now) {
      stop.textContent = copy('Hủy hiệu chỉnh', 'Cancel calibration');
      calibration.started = now;
      calibration.samples = [];
      calibration.vertical = [[], []];
      calibration.horizontalEyes = [[], []];
      progress.max = calibration.geometry ? positions.length : calibrationPositions.length;
      progress.value = progress.max - calibration.pending.length;
      target.removeAttribute('style');
      target.hidden = false;
      stripes.hidden = true;
      const index = calibration.pending[0];
      if (index === 5) {
        delete calibration.points.check;
        for (const eye of calibration.horizontalPoints) delete eye.check;
      }
      if (isVerticalCheck(index)) {
        for (const eye of calibration.eyePoints) delete eye['check-down'];
      }
      target.dataset.position = positions[index];
      calibrationStatus.textContent = copy(
        `Hiệu chỉnh Demo · Điểm ${progress.value + 1}/${progress.max}\n${directions[index]} · Giữ đầu yên và nhìn chấm vàng.`,
        `Demo calibration · Point ${progress.value + 1}/${progress.max}\n${directions[index]} · Keep your head still and look at the yellow dot.`,
      );
    }
    function finishCalibration(passed, now, message) {
      stop.textContent = copy('Dừng camera', 'Stop camera');
      const points = calibration.points;
      const calibrationCenterY = calibration.centerY;
      const verticalEye = calibration.verticalEye;
      const gazePoints = calibration.gazePoints;
      const geometry = calibration.geometry;
      const verticalGeometry = calibration.verticalGeometry;
      const sameWidth = Math.abs(stimulus.clientWidth - calibration.width) <= 5;
      const sameHeight = Math.abs(stimulus.clientHeight - calibration.height) <= 5;
      const gazeAngles = gaze && geometry && gazePoints ? {
        x: sameWidth ? angularCalibration(gazePoints, geometry) : null,
        y: sameHeight ? angularCalibration(gazePoints, calibration.verticalGeometry, true) : null,
      } : null;
      const angle = Math.abs(stimulusSize() - calibration.stimulusSize) <= 5
        ? angularCalibration(points, geometry, verticalTest) : null;
      if (passed && geometry && !(gaze ? gazeAngles?.x?.toAngle && gazeAngles?.y?.toAngle : angle?.toAngle)) {
        passed = false;
        message = copy('Điểm đối chứng chưa đạt. Hiệu chỉnh lại hoặc bỏ trống số đo để chạy theo tỷ lệ ảnh.', 'Calibration check failed. Calibrate again or clear the measurements to use image-space tracking.');
      }
      calibration = undefined;
      progress.hidden = true;
      setStep(passed ? 2 : 1);
      if (!passed) {
        stimulus.hidden = true;
        angleSetup.hidden = !supportsAngle;
      }
      calibrate.disabled = false;
      calibrate.textContent = retry
        ? copy('Thử lại điểm còn thiếu', 'Retry remaining points')
        : copy('Hiệu chỉnh lại', 'Calibrate again');
      if (!passed) calibrationStatus.textContent = message;
      if (passed) {
        calibrationStatus.textContent = copy(
          'Theo dõi Demo đạt kiểm tra tín hiệu camera. Nhìn vào giữa để bắt đầu bài đo.',
          'Demo tracking passed the camera signal check. Look at the center to start the test.',
        );
        target.dataset.position = 'center';
        calibrate.disabled = true;
        const time = now + 2200;
        measurement = { points, centerY: calibrationCenterY, verticalEye, gazePoints, position: 'center', start: time, samples: [], results: [], trace: [], total: 0,
          sequence: transitions ? cueSequence(test) : [], phases: [], stimulusWidth: stimulus.clientWidth,
          stimulusSize: stimulusSize(), stimulusHeight: stimulus.clientHeight, angle, geometry, gazeAngles,
          sameWidth, sameHeight, verticalGeometry };
        pause.hidden = false;
        pause.disabled = false;
        pause.textContent = copy('Tạm dừng', 'Pause');
      }
    }
    function advanceMeasurement(now) {
      const run = measurement;
      if (run.pausedAt !== undefined || now < run.start) return;
      if (!measuring) {
        measuring = true;
        stop.textContent = copy('Kết thúc lượt', 'End session');
        run.replayRequested = recordReplay.checked;
        recordReplay.disabled = true;
        if (run.replayRequested) replay.start(stream);
        postCameraMessage({ type: 'eye-run-started' });
      }
      const elapsed = now - run.start;
      const cue = stimulusAt(test, elapsed, run.sequence);
      if (transitions && run.cue !== undefined && run.cueIndex !== cue?.cue && (!anti || run.position !== 'center')) {
        const target = anti ? run.position === 'left' ? 'right' : 'left' : run.position;
        const from = verticalTest && run.from === 'center' ? run.centerY : run.points[anti ? 'center' : run.from];
        const to = verticalTest && target === 'center' ? run.centerY : run.points[target];
        run.results.push(scoreTransition(run.samples, run.cue, from, to, anti, verticalTest ? .006 : .015, run.angle?.toAngle));
      }
      if (!cue) {
        const valid = run.results.filter(Boolean).map(item => item.latency).sort((a, b) => a - b);
        const count = valid.length;
        const median = count >= 3 ? Math.round((valid[Math.floor((count - 1) / 2)] + valid[Math.floor(count / 2)]) / 2) : null;
        const coverage = run.total ? Math.round(100 * run.trace.length / run.total) : 0;
        const metrics = transitions ? transitionMetrics(run.results, anti)
          : test === 'smooth-pursuit' ? pursuitMetrics(run.trace, run.points, stimulusAt)
          : Object.fromEntries(Array.from({ length: test === 'okn' ? 2 : 5 }, (_, index) => {
            const phase = run.phases[index];
            return [`hold${index}`, phase?.total ? Math.round(100 * phase.valid / phase.total) : null];
          }));
        if (test === 'okn') {
          const width = run.resized ? 0 : run.stimulusWidth;
          Object.assign(metrics, oknMetrics(
            run.trace, run.points, width, OKN_SPEED_PX_S, OKN_REVERSAL_MS, width ? run.angle?.toAngle : undefined,
          ));
        }
        if (gaze) {
          const angles = run.geometry ? {
            x: run.resized ? null : run.gazeAngles?.x?.toAngle,
            y: run.heightChanged ? null : run.gazeAngles?.y?.toAngle,
          } : undefined;
          Object.assign(metrics, gazeMetrics(run.trace, run.gazePoints, run.centerY, angles));
          if (angles) {
            metrics.gazeAngleX = angles.x ? 1 : 0;
            metrics.gazeAngleY = angles.y ? 1 : 0;
          }
        }
        if (test === 'smooth-pursuit') metrics.correctiveSaccades = countCatchUpSaccades(run.trace, run.points, stimulusAt, 60000);
        const geometryStable = !run.resized && (verticalTest ? run.sameHeight : run.sameWidth);
        Object.assign(metrics, stimulusGeometryMetrics(test, geometryStable ? run.geometry : null, run.stimulusWidth,
          run.sameHeight && !run.heightChanged ? run.verticalGeometry : null));
        if (run.geometry && !gaze) {
          metrics.angleCheckError = run.angle?.error == null ? null : Math.round(run.angle.error * 100) / 100;
          metrics.angleAccepted = !run.resized && run.angle?.toAngle ? 1 : 0;
          if (metrics.angleAccepted && test === 'smooth-pursuit') {
            metrics.angularPursuitSpeed = angularPursuitSpeed(run.trace, run.angle.toAngle, stimulusAt);
          }
          if (metrics.angleAccepted && transitions && !anti) {
            const peaks = run.results.filter(result => result?.angularPeak != null).map(result => result.angularPeak);
            metrics.angularSaccadePeak = peaks.length >= 3 ? Math.round(100 * peaks.reduce((sum, value) => sum + value, 0) / peaks.length) / 100 : null;
          }
        }
        metrics.pauseCount = run.pauseCount ?? 0;
        const trace = [];
        for (const sample of run.trace) {
          const bin = Math.floor(sample.time / 500);
          if (trace.at(-1)?.[0] === bin) continue;
          trace.push([bin, Math.round(sample.x * 1000), Math.round(sample.y * 1000)]);
        }
        const qualityResult = copy(`Hoàn tất · ${coverage}% mẫu theo dõi hợp lệ.`, `Complete · ${coverage}% valid tracking samples.`);
        const outcome = !transitions ? qualityResult : median !== null
          ? copy(`Độ trễ trung vị ước tính ${median} ms · ${count}/${run.results.length} lượt hợp lệ.`, `Estimated median latency ${median} ms · ${count}/${run.results.length} valid cues.`)
          : copy(`Chưa đủ tín hiệu để tính độ trễ · ${count}/${run.results.length} lượt hợp lệ.`, `Insufficient signal to estimate latency · ${count}/${run.results.length} valid cues.`);
        measurement = undefined;
        measuring = false;
        postCameraMessage({
          type: 'eye-result', replay: Boolean(run.replayRequested), total: run.total, valid: run.trace.length,
          latencyMs: median, validCues: count, cues: run.results.length, trace, metrics,
        });
        if (run.replayRequested) replay.finish(() => postCameraMessage({ type: 'eye-replay-closed' }));
        closeCamera(outcome, run.replayRequested);
        return;
      }
      target.hidden = cue.stripes !== undefined;
      stripes.hidden = cue.stripes === undefined;
      if (cue.stripes !== undefined) stripes.style.backgroundPositionX = `${cue.stripes}px`;
      else {
        target.style.left = `${cue.x}%`;
        target.style.top = `${cue.y}%`;
      }
      run.phase = test === 'okn' ? cue.phase : test === 'gaze-evoked' ? cue.cue : undefined;
      if (transitions && cue.cue !== run.cueIndex) {
        run.from = run.position;
        run.position = cue.position;
        run.cueIndex = cue.cue;
        run.cue = now;
        run.samples = [];
      }
      const second = Math.floor(elapsed / 1000);
      if (run.second !== second) {
        run.second = second;
        calibrationStatus.dataset.elapsedMs = String(Math.floor(elapsed));
        const duration = test === 'anti-saccade' ? 45 : 60;
        calibrationStatus.textContent = copy(`Đang đo · ${duration - second} giây còn lại`, `Measuring · ${duration - second} seconds left`);
      }
    }
    function pauseMeasurement(now, signalLost) {
      measurement.pausedAt = now;
      calibrationStatus.dataset.elapsedMs = String(Math.max(0, Math.floor(now - measurement.start)));
      measurement.pauseCount = (measurement.pauseCount ?? 0) + 1;
      measurement.signalLost = signalLost;
      measurement.samples = [];
      measurement.cue = undefined;
      target.hidden = true;
      stripes.hidden = true;
      pause.disabled = signalLost;
      pause.textContent = copy('Tiếp tục', 'Resume');
      calibrationStatus.textContent = signalLost
        ? copy('Đã tạm dừng vì mất tín hiệu. Chỉnh lại tư thế hoặc ánh sáng.', 'Paused because eye tracking was lost. Adjust your position or lighting.')
        : copy(`Đã tạm dừng · lần ${measurement.pauseCount}`, `Paused · ${measurement.pauseCount} times`);
    }
    pause.onclick = () => {
      if (!measurement || pause.disabled) return;
      const now = performance.now();
      if (measurement.pausedAt === undefined) {
        pauseMeasurement(now, false);
      } else {
        measurement.start += now - measurement.pausedAt;
        measurement.pausedAt = undefined;
        measurement.signalLost = false;
        measurement.signalLostAt = undefined;
        measurement.second = undefined;
        pause.textContent = copy('Tạm dừng', 'Pause');
      }
    };
    calibrate.hidden = false;
    calibrate.disabled = true;
    calibrate.textContent = copy('Bắt đầu hiệu chỉnh Demo', 'Start demo calibration');
    calibrationStatus.hidden = false;
    calibrationStatus.textContent = copy(
      'Giữ điện thoại và đầu yên, để rõ cả hai mắt. Nhìn lần lượt 5 điểm cố định bằng mắt. Nếu nhập số đo, sẽ có thêm điểm đối chứng. Đây là cấu hình Demo.',
      'Keep the phone and your head steady, with both eyes visible. Look at the 5 fixed points in turn. Entering measurements adds check points. This is a demo configuration.',
    );
    calibrate.onclick = () => {
      const distance = supportsAngle ? distanceInput.value.trim() : '';
      const width = supportsAngle ? widthInput.value.trim() : '';
      const height = gaze ? heightInput.value.trim() : '';
      const geometry = measuredGeometry(Number(distance.replace(',', '.')), Number(width.replace(',', '.')));
      const verticalGeometry = gaze ? measuredGeometry(Number(distance.replace(',', '.')), Number(height.replace(',', '.'))) : null;
      if ((distance || width || height) && (!geometry || gaze && !verticalGeometry)) {
        angleSetup.open = true;
        calibrationStatus.hidden = false;
        calibrationStatus.textContent = copy('Nhập khoảng cách 15–100 cm và kích thước các vạch 3–30 cm. Bạn cũng có thể để trống toàn bộ.', 'Enter a viewing distance of 15–100 cm and line dimensions of 3–30 cm. Or leave all fields blank.');
        return;
      }
      if (retry?.geometry?.distance !== geometry?.distance || retry?.geometry?.size !== geometry?.size ||
          retry?.verticalGeometry?.size !== verticalGeometry?.size) retry = undefined;
      calibrate.disabled = true;
      calibrationStatus.hidden = false;
      status.hidden = true;
      stimulus.hidden = false;
      angleSetup.hidden = true;
      progress.hidden = false;
      setStep(1);
      calibration = retry ?? { pending: (geometry ? positions : calibrationPositions).map((_, index) => index),
        points: {}, noise: {}, eyePoints: [{}, {}], geometry, verticalGeometry, horizontalPoints: [{}, {}],
        stimulusSize: stimulusSize(), width: stimulus.clientWidth, height: stimulus.clientHeight };
      retry = undefined;
      showCalibrationStep(performance.now());
    };
    function frame(now) {
      if (current !== generation) return;
      try {
        if (calibration && now - calibration.started >= 10000) {
          const index = calibration.pending[0];
          const direction = directions[index];
          retry = calibration;
          finishCalibration(false, now, copy(
            `Điểm ${direction.toLowerCase()} chưa đủ mẫu. Giữ đầu yên, nhìn đúng chấm bằng mắt rồi thử lại điểm này.`,
            `${direction} needs more samples. Keep your head still, look at the dot with your eyes, then retry this point.`,
          ));
        }
        if (measurement) advanceMeasurement(now);
        if (current !== generation) return;
        if (video.readyState >= 2 && video.currentTime !== lastMediaTime && now - last >= 65) {
          last = now;
          lastMediaTime = video.currentTime;
          const { faceLandmarks } = detector.detectForVideo(video, now);
          drawing.clearRect(0, 0, canvas.width, canvas.height);
          const left = iris(faceLandmarks[0], [474, 475, 476, 477], '#68f7a6');
          const right = iris(faceLandmarks[0], [469, 470, 471, 472], '#ffb35d');
          if (measurement?.replayRequested) {
            replay.sample(now, measurement.pausedAt === undefined ? [left, right].filter(Boolean) : []);
          }
          if (processed % 3 === 0) lastLight = sampleLight();
          const eyesVisible = [Boolean(right), Boolean(left)];
          recent.push({ time: now, both: Boolean(left && right), eyesVisible, light: lastLight, anchor: faceLandmarks[0]?.[168] });
          recent = recent.filter(sample => now - sample.time <= 1000);
          processed++;
          const live = cameraQuality(recent, now);
          const phoneMoving = now - lastPhoneMotionAt < 400;
          const unstable = live.moved || phoneMoving;
          const readyForCalibration = live.count >= 4 && live.coverage >= .65 && !unstable && !live.dark;
          const singleReady = eye => live.count >= 4 && !live.dark && !unstable &&
            recent.filter(sample => sample.eyesVisible[eye]).length / live.count >= .65;
          if (measurement && now >= measurement.start) {
            const ready = measurement.verticalEye == null
              ? readyForCalibration && Boolean(left && right)
              : singleReady(measurement.verticalEye) && eyesVisible[measurement.verticalEye];
            if (measurement.signalLost) pause.disabled = !ready;
            else if (measurement.pausedAt === undefined) {
              measurement.signalLostAt = ready ? undefined : measurement.signalLostAt ?? now;
              if (measurement.signalLostAt !== undefined && now - measurement.signalLostAt >= 1500) {
                pauseMeasurement(now, true);
              }
            }
          }
          const horizontal = eyePosition(faceLandmarks[0]);
          const vertical = eyesVisible.map((visible, eye) => visible ? eyePosition(faceLandmarks[0], true, eye) : NaN);
          const anchor = faceLandmarks[0]?.[168];
          if (measurement && now >= measurement.start && measurement.pausedAt === undefined) {
            const eye = measurement.verticalEye;
            const x = eye == null ? horizontal : eyePosition(faceLandmarks[0], false, eye);
            const y = eye == null ? (vertical[0] + vertical[1]) / 2 : vertical[eye];
            const usable = eye == null ? live.stable && !phoneMoving && left && right : singleReady(eye) && eyesVisible[eye];
            const valid = usable && Number.isFinite(x) && Number.isFinite(y);
            measurement.total++;
            if ((test === 'okn' || measurement.geometry) && Math.abs(stimulusSize() - measurement.stimulusSize) > 5) measurement.resized = true;
            if (gaze && measurement.geometry && Math.abs(stimulus.clientHeight - measurement.stimulusHeight) > 5) measurement.heightChanged = true;
            if (valid) measurement.trace.push({ time: now - measurement.start, x, y });
            if (measurement.phase !== undefined) {
              const phase = measurement.phases[measurement.phase] ??= { total: 0, valid: 0 };
              phase.total++;
              if (valid) phase.valid++;
            }
            if (transitions && now > measurement.cue) measurement.samples.push({
              time: now,
              value: valid ? verticalTest ? y : x : NaN,
            });
          }
          const shifted = calibration?.anchor && anchor && Math.hypot(anchor.x - calibration.anchor.x, anchor.y - calibration.anchor.y) > .06;
          if (calibration) {
            calibration.shiftedSince = shifted ? calibration.shiftedSince ?? now : undefined;
            if (shifted && now - calibration.shiftedSince >= 450) {
              retry = undefined;
              finishCalibration(false, now, copy(
                'Vị trí khuôn mặt đã đổi. Căn lại cả hai mắt trong khung rồi hiệu chỉnh lại từ đầu.',
                'Your face changed position. Put both eyes back in frame and restart calibration.',
              ));
            }
          }
          if (calibration) {
            if (unstable || live.dark || shifted) {
              calibration.samples.length = 0;
              calibration.vertical = [[], []];
              calibration.horizontalEyes = [[], []];
              progress.value = progress.max - calibration.pending.length;
            }
            const index = calibration.pending[0];
            if (!shifted && live.count >= 4 && !live.dark && !unstable && now - calibration.started >= 700) {
              const position = positions[index];
              const verticalPoint = index === 3 || index === 4 || isVerticalCheck(index);
              const add = (samples, value) => (Number.isFinite(value) ? [...samples, { time: now, value }] : samples)
                .filter(sample => now - sample.time <= 1600).slice(-12);
              if (!verticalPoint && readyForCalibration && left && right) {
                calibration.samples = add(calibration.samples, horizontal);
                if (test === 'gaze-evoked') calibration.horizontalEyes = calibration.horizontalEyes.map(
                  (samples, eye) => add(samples, eyePosition(faceLandmarks[0], false, eye)),
                );
              }
              if (index === 0 || verticalPoint) calibration.vertical = calibration.vertical.map((samples, eye) => add(samples, vertical[eye]));
              const point = calibrationPoint(calibration.samples);
              const away = (sample, center, noise, floor, opposite) => sample && Number.isFinite(center) &&
                Math.abs(sample.value - center) >= Math.max(floor, 3 * Math.max(noise, sample.noise)) &&
                (!Number.isFinite(opposite) || (sample.value - center) * (opposite - center) < 0);
              const horizontalMatch = index !== 1 && index !== 2 || away(point, calibration.points.center,
                calibration.noise.center, .015, index === 2 ? calibration.points.left : undefined);
              const estimates = calibration.vertical.map((samples, eye) => {
                const sample = calibrationPoint(samples);
                if (index !== 3 && index !== 4) return sample;
                const previous = calibration.eyePoints[eye];
                return away(sample, previous.center?.value, previous.center?.noise, .006,
                  index === 4 ? previous.up?.value : undefined) ? sample : null;
              });
              const checkEye = isVerticalCheck(index) ? chooseVerticalEye(calibration.eyePoints) : null;
              const compatible = isVerticalCheck(index) ? checkEye !== null && !!estimates[checkEye] : estimates.some((estimate, eye) => estimate &&
                (index === 0 || calibration.eyePoints[eye].center && (index === 3 || calibration.eyePoints[eye].up)));
              const count = verticalPoint ? Math.max(...calibration.vertical.map(samples => samples.length)) : calibration.samples.length;
              progress.value = progress.max - calibration.pending.length + Math.min(.95, count / 8);
              if (verticalPoint ? compatible : point && horizontalMatch && (index !== 0 || compatible)) {
                  if (index === 0 || verticalPoint) estimates.forEach((estimate, eye) => {
                    calibration.eyePoints[eye][position] = estimate;
                  });
                  calibration.anchor ??= anchor;
                  if (point) {
                    calibration.points[position] = point.value;
                    calibration.noise[position] = point.noise;
                    if (test === 'gaze-evoked') calibration.horizontalEyes.forEach((samples, eye) => {
                      calibration.horizontalPoints[eye][position] = calibrationPoint(samples)?.value;
                    });
                  }
                  calibration.pending.shift();
                  if (!calibration.pending.length) {
                    prepareVerticalAxis();
                    const issue = calibrationIssue(calibration.points, calibration.centerY, calibration.noise, test);
                    const hint = {
                      horizontal: copy('Chưa phân biệt được trái và phải. Nhìn thẳng vào chấm ở từng mép bằng mắt, giữ mũi hướng về camera.', 'Left and right could not be distinguished. Look directly at each edge target while keeping your nose facing the camera.'),
                      vertical: copy('Chưa phân biệt được trên và dưới. Giữ cằm yên, nhìn lên hoặc xuống bằng mắt và giữ thấy rõ mống mắt.', 'Up and down could not be distinguished. Keep your chin still and look up or down with your eyes while keeping your irises visible.'),
                      both: copy('Chưa phân biệt được cả hai trục. Cố định điện thoại và chỉ đưa mắt đến từng chấm vàng.', 'Neither axis could be distinguished. Keep the phone steady and move only your eyes to each yellow dot.'),
                    };
                    finishCalibration(!issue, now, issue ? hint[issue] : undefined);
                  } else showCalibrationStep(now);
              }
            }
          } else {
            calibrate.disabled = Boolean(measurement);
          }
          if (now - lastStatus >= 500) {
            lastStatus = now;
            quality.hidden = false;
            const eye = measurement?.verticalEye;
            const signalReady = eye != null ? singleReady(eye) : measurement ? live.stable && !phoneMoving : readyForCalibration;
            quality.dataset.level = live.dark || unstable ? 'poor' : signalReady ? 'ready' : 'adjust';
            const label = live.dark ? copy('Ảnh tối. Thử chiếu sáng đều vào mặt.', 'The image is dark. Try lighting your face evenly.')
              : phoneMoving ? copy('Điện thoại đang rung hoặc đổi góc. Đặt máy cố định.', 'The phone is moving or tilting. Hold it steady.')
              : live.moved ? copy('Khuôn mặt dịch chuyển trong ảnh. Giữ yên đầu và điện thoại.', 'Your face moved in the image. Keep your head and phone steady.')
              : signalReady ? copy('Tín hiệu ổn định', 'Signal stable')
              : copy('Chưa đủ tín hiệu. Đặt cả hai mắt vào khung hình.', 'Signal is incomplete. Keep both eyes in view.');
            quality.textContent = label;
          }
        }
        if (current === generation) request = requestAnimationFrame(frame);
      } catch {
        closeCamera(copy('MediaPipe không xử lý được khung camera.', 'MediaPipe could not process the camera frame.'));
      }
    }
    request = requestAnimationFrame(frame);
  } catch {
    if (current === generation) closeCamera(phase === 'permission'
      ? copy('Không mở được camera. Kiểm tra quyền camera của Expo Go.', 'Could not start the camera. Check camera permission for Expo Go.')
      : copy('Không tải được MediaPipe. Kiểm tra mạng hoặc thử mở bằng Safari.', 'Could not load MediaPipe. Check the connection or try Safari.'));
  }
});

if (requested === 'video-review') {
  window.stopEyeTracking = setupVideoReview({
    copy,
    openDetector,
    publish: result => window.ReactNativeWebView?.postMessage(JSON.stringify({
      ...result, test: requested, type: 'eye-result',
    })),
  });
}
if (requested === 'npc-assist') {
  window.stopEyeTracking = setupNpcAssist({
    copy,
    openDetector,
    phoneMoving: time => time - lastPhoneMotionAt < 400,
    publish: (type, result) => {
      if (type === 'eye-camera-inactive') lastPhoneMotionAt = -Infinity;
      window.ReactNativeWebView?.postMessage(JSON.stringify({ test: requested, type, result }));
    },
  });
}

