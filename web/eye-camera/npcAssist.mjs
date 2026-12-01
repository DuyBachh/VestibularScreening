import { eyePosition } from './calibration.mjs?v=8';

export const NPC_CALIBRATION_CM = 30;

export function npcFaceScale(landmarks) {
  const left = landmarks?.[33];
  const right = landmarks?.[263];
  const nose = landmarks?.[168];
  if (![left, right, nose].every(point => point && Number.isFinite(point.x) &&
      Number.isFinite(point.y) && point.x > .03 && point.x < .97 && point.y > .03 && point.y < .97)) return null;
  const width = Math.abs(right.x - left.x);
  if (width < .08 || Math.abs(left.y - right.y) > width * .2 ||
      Math.abs(nose.x - (left.x + right.x) / 2) > width * .12) return null;
  return width;
}

function stableScale(samples) {
  if (samples.length < 5) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[2];
  return sorted[4] - sorted[0] <= median * .08 ? median : null;
}

export function npcDistanceCm(reference, scale) {
  if (!(reference > 0 && scale > 0)) return null;
  const cm = NPC_CALIBRATION_CM * reference / scale;
  return Number.isFinite(cm) && cm >= 3 && cm <= 60 ? Math.round(cm * 10) / 10 : null;
}

export function canCaptureNpcPoint(state, cm, near) {
  if (state !== 'candidate' || !Number.isFinite(cm)) return false;
  return near === null ? cm <= NPC_CALIBRATION_CM - 1.5 : cm >= near + .5;
}

/** Detect a sustained reversal of the two-eye convergence signal in the current phase. */
export function createNpcHint() {
  let phase = 'approach';
  let anchor;
  let settledAt;
  let lastTime;
  let samples = [];
  let extreme;
  let baseline;
  let candidateAt;
  function reset() {
    anchor = undefined;
    settledAt = undefined;
    lastTime = undefined;
    samples = [];
    extreme = undefined;
    baseline = undefined;
    candidateAt = undefined;
  }
  return {
    setPhase(next) { phase = next; reset(); },
    reset,
    observe({ time, left, right, face }) {
      if (![time, left, right, face?.x, face?.y].every(Number.isFinite)) {
        reset();
        return 'unavailable';
      }
      if (lastTime !== undefined && (time <= lastTime || time - lastTime > 250)) reset();
      if (anchor && Math.hypot(anchor.x - face.x, anchor.y - face.y) > .035) {
        reset();
        return 'unavailable';
      }
      lastTime = time;
      anchor ??= face;
      settledAt ??= time;
      samples.push(left - right);
      if (samples.length > 5) samples.shift();
      if (samples.length < 5 || time - settledAt < 400) return 'settling';
      const signal = [...samples].sort((a, b) => a - b)[2];
      const direction = phase === 'approach' ? 1 : -1;
      const signed = direction * signal;
      baseline ??= signed;
      extreme = extreme === undefined ? signed : Math.max(extreme, signed);
      if (phase === 'approach' && extreme - baseline < .02) return 'ready';
      if (extreme - signed < .035) {
        candidateAt = undefined;
        return 'ready';
      }
      candidateAt ??= time;
      return time - candidateAt >= 300 ? 'candidate' : 'ready';
    },
  };
}

export function setupNpcAssist({ copy, openDetector, publish, phoneMoving }) {
  const panel = document.querySelector('#npc-assist');
  const stage = document.querySelector('#npc-stage');
  const video = document.querySelector('#npc-video');
  const status = document.querySelector('#npc-status');
  const start = document.querySelector('#npc-start');
  const mark = document.querySelector('#npc-mark');
  const finish = document.querySelector('#npc-finish');
  const hint = createNpcHint();
  const distanceMode = document.querySelector('#npc-distance-mode');
  const calibrate = document.querySelector('#npc-calibrate');
  const target = document.querySelector('#npc-target');
  document.querySelector('main').dataset.npc = 'true';
  panel.hidden = false;
  document.querySelector('#npc-title').textContent = copy('Camera hỗ trợ NPC', 'NPC camera assistance');
  document.querySelector('#npc-intro').textContent = copy(
    'Cố định điện thoại sao cho thấy hai mắt. Dùng một mục tiêu riêng và thước. Khi hiện gợi ý, kiểm tra với người được đo rồi bấm xác nhận mốc nếu phù hợp.',
    'Keep the phone fixed with both eyes visible. Use a separate target and ruler. When a hint appears, check with the participant before confirming the point.',
  );
  distanceMode.addEventListener('change', () => {
    document.querySelector('#npc-intro').textContent = distanceMode.checked
      ? copy('Dùng chấm trên màn hình làm mục tiêu. Hiệu chỉnh bằng thước ở 30 cm, rồi di chuyển điện thoại chậm. Camera sẽ tự ghi mốc khi tín hiệu đủ rõ. Bạn cũng có thể tự xác nhận mốc.',
        'Use the onscreen dot as the target. Calibrate at 30 cm with a ruler, then move the phone slowly. The camera captures each point when the signal is clear. You can also confirm a point yourself.')
      : copy('Cố định điện thoại để thấy cả hai mắt. Dùng mục tiêu riêng và thước để ghi khoảng cách.',
        'Keep the phone fixed with both eyes visible. Use a separate target and ruler to record each distance.');
  });
  start.textContent = copy('Bật camera trước', 'Start front camera');
  document.querySelector('#npc-distance-label').textContent = copy('Ước tính cm bằng camera', 'Estimate cm with camera');
  calibrate.textContent = copy('Chốt mốc 30 cm', 'Capture 30 cm reference');
  finish.textContent = copy('Quay lại nhập số đo', 'Return to enter readings');
  let version = 0;
  let stream;
  let detector;
  let animation;
  let phase = 'approach';
  let showMark = false;
  let automatic = false;
  let reference = null;
  let near = null;
  let scaleSamples = [];
  let lastSample = -Infinity;

  calibrate.addEventListener('click', () => {
    if (calibrate.disabled || performance.now() - lastSample > 300) return;
    reference = stableScale(scaleSamples);
    if (!reference) return;
    calibrate.hidden = true;
    hint.reset();
  });

  function stop() {
    version++;
    cancelAnimationFrame(animation);
    if (stream) publish('eye-camera-inactive');
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.srcObject = null;
    try { detector?.close(); } catch { /* Camera tracks are already closed. */ }
    detector = undefined;
    stage.hidden = true;
    calibrate.hidden = true;
    target.hidden = true;
    distanceMode.disabled = false;
    mark.hidden = true;
    showMark = false;
    start.disabled = false;
    start.hidden = false;
    hint.reset();
  }
  finish.addEventListener('click', () => { stop(); publish('npc-assist-closed'); });
  addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  function recordPoint(cm) {
    if (phase === 'approach') {
      near = cm;
      phase = 'recovery';
      hint.setPhase(phase);
      mark.textContent = copy('Xác nhận đã hồi phục', 'Confirm recovery');
      mark.disabled = true;
      showMark = false;
      return false;
    } else {
      stop();
      if (automatic) publish('npc-assist-result', { near, recovery: cm });
      else status.textContent = copy('Đã ghi nhận hai mốc. Quay lại để nhập khoảng cách đọc từ thước.', 'Both points were marked. Go back to enter the ruler readings.');
      return true;
    }
  }

  mark.addEventListener('click', () => {
    if (!showMark || performance.now() - lastSample > 300) return;
    const cm = automatic ? npcDistanceCm(reference, stableScale(scaleSamples)) : null;
    if (automatic && (cm === null || (near !== null && cm < near))) return;
    recordPoint(cm);
  });

  start.addEventListener('click', async () => {
    const current = ++version;
    start.disabled = true;
    automatic = distanceMode.checked;
    distanceMode.disabled = true;
    reference = null;
    near = null;
    scaleSamples = [];
    lastSample = -Infinity;
    status.textContent = copy('Đang mở camera và mô hình…', 'Opening the camera and model…');
    try {
      const input = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      if (current !== version) { input.getTracks().forEach(track => track.stop()); return; }
      stream = input;
      video.srcObject = input;
      stage.hidden = false;
      await video.play();
      if (current !== version) return;
      const task = await openDetector();
      if (current !== version) { task.close(); return; }
      detector = task;
      publish('eye-camera-active');
      phase = 'approach';
      hint.setPhase(phase);
      start.hidden = true;
      target.hidden = !automatic;
      calibrate.hidden = !automatic;
      calibrate.disabled = true;
      mark.hidden = false;
      mark.disabled = true;
      mark.textContent = copy('Xác nhận mất hội tụ', 'Confirm break');
      let lastFrame = -Infinity;
      let lastMediaTime = -1;
      function frame(time) {
        if (current !== version) return;
        if (time - lastFrame >= 90 && video.readyState >= 2 && video.currentTime !== lastMediaTime) {
          lastFrame = time;
          lastMediaTime = video.currentTime;
          try {
            const landmarks = detector.detectForVideo(video, time).faceLandmarks[0];
            const moving = phoneMoving(time);
            if (time - lastSample > 250) scaleSamples = [];
            lastSample = time;
            const scale = automatic ? npcFaceScale(landmarks) : null;
            if (scale === null) scaleSamples = [];
            else scaleSamples = [...scaleSamples.slice(-4), scale];
            const steadyScale = stableScale(scaleSamples);
            if (automatic && !reference) {
              calibrate.disabled = !steadyScale || moving;
              mark.disabled = true;
              status.textContent = copy('Dùng thước đặt mặt màn hình cách sống mũi 30 cm. Giữ máy yên, nhìn chấm và bấm chốt mốc.', 'Use a ruler to position the screen 30 cm from the bridge of the nose. Hold still, look at the dot, then capture the reference.');
              animation = requestAnimationFrame(frame);
              return;
            }
            const cm = automatic ? npcDistanceCm(reference, steadyScale) : null;
            const state = hint.observe({ time, face: (automatic ? scale === null : moving) ? null : landmarks?.[168], left: eyePosition(landmarks, false, 0), right: eyePosition(landmarks, false, 1) });
            if (automatic && canCaptureNpcPoint(state, cm, near)) {
              if (recordPoint(cm)) return;
              status.textContent = copy(`Đã ghi mốc mất hội tụ: ${cm} cm. Từ từ đưa điện thoại ra xa.`,
                `Break recorded: ${cm} cm. Slowly move the phone farther away.`);
              animation = requestAnimationFrame(frame);
              return;
            }
            showMark = state === 'ready' || state === 'candidate';
            if (automatic) showMark = showMark && cm !== null && (near === null || cm >= near);
            mark.disabled = !showMark;
            if (!showMark) status.textContent = copy('Giữ máy yên và để cả hai mắt trong khung.', 'Hold the phone steady and keep both eyes in frame.');
            else if (state === 'candidate') status.textContent = phase === 'approach'
              ? copy('Hai mắt có dấu hiệu đổi hướng hội tụ. Kiểm tra điểm mất hội tụ.', 'The eyes show a convergence change. Check for a break.')
              : copy('Hai mắt có dấu hiệu hội tụ lại. Kiểm tra điểm hồi phục.', 'The eyes show a convergence change. Check for recovery.');
            else status.textContent = phase === 'approach'
              ? copy('Đưa mục tiêu lại gần từ từ. Xác nhận khi thấy mất hội tụ.', 'Move the target closer slowly. Confirm if a break occurs.')
              : copy('Đưa mục tiêu ra xa từ từ. Xác nhận khi thấy hồi phục.', 'Move the target away slowly. Confirm if recovery occurs.');
            if (automatic) {
              if (cm === null) status.textContent += copy(' Giữ yên để đọc khoảng cách.', ' Hold still to read the distance.');
              else if (near !== null && cm < near) status.textContent += copy(' Đưa điện thoại ra xa hơn mốc mất hội tụ.', ' Move the phone farther than the break point.');
              else status.textContent += copy(` Ước tính: ${cm} cm. Giữ chấm trên đường giữa.`, ` Estimated: ${cm} cm. Keep the dot on the midline.`);
            }
          } catch {
            stop();
            status.textContent = copy('Chưa theo dõi được hai mắt. Bạn vẫn có thể ghi số đo bằng thước.', 'Both eyes could not be tracked. You can still enter ruler readings.');
            return;
          }
        }
        animation = requestAnimationFrame(frame);
      }
      animation = requestAnimationFrame(frame);
    } catch {
      if (current !== version) return;
      stop();
      status.textContent = copy('Không mở được camera hoặc mô hình. Kiểm tra quyền camera rồi thử lại.', 'The camera or model could not open. Check camera permission and try again.');
    }
  });
  return stop;
}
