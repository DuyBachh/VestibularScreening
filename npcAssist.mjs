import { eyePosition } from './calibration.mjs?v=8';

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
  document.querySelector('main').dataset.npc = 'true';
  panel.hidden = false;
  document.querySelector('#npc-title').textContent = copy('Camera hỗ trợ NPC', 'NPC camera assistance');
  document.querySelector('#npc-intro').textContent = copy(
    'Cố định điện thoại sao cho thấy hai mắt. Dùng một mục tiêu riêng và thước. Khi hiện gợi ý, kiểm tra với người được đo rồi bấm xác nhận mốc nếu phù hợp.',
    'Keep the phone fixed with both eyes visible. Use a separate target and ruler. When a hint appears, check with the participant before confirming the point.',
  );
  start.textContent = copy('Bật camera trước', 'Start front camera');
  finish.textContent = copy('Quay lại nhập số đo', 'Return to enter readings');
  let version = 0;
  let stream;
  let detector;
  let animation;
  let phase = 'approach';
  let showMark = false;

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
    mark.hidden = true;
    showMark = false;
    start.disabled = false;
    start.hidden = false;
    hint.reset();
  }
  finish.addEventListener('click', () => { stop(); publish('npc-assist-closed'); });
  addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  mark.addEventListener('click', () => {
    if (!showMark) return;
    if (phase === 'approach') {
      phase = 'recovery';
      hint.setPhase(phase);
      mark.textContent = copy('Xác nhận đã hồi phục', 'Confirm recovery');
      mark.disabled = true;
      showMark = false;
    } else {
      stop();
      status.textContent = copy('Đã ghi nhận hai mốc. Quay lại để nhập khoảng cách đọc từ thước.', 'Both points were marked. Go back to enter the ruler readings.');
    }
  });

  start.addEventListener('click', async () => {
    const current = ++version;
    start.disabled = true;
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
            const state = hint.observe({ time, face: moving ? null : landmarks?.[168], left: eyePosition(landmarks, false, 0), right: eyePosition(landmarks, false, 1) });
            showMark = state === 'ready' || state === 'candidate';
            mark.disabled = !showMark;
            if (!showMark) status.textContent = copy('Giữ máy yên và để cả hai mắt trong khung.', 'Hold the phone steady and keep both eyes in frame.');
            else if (state === 'candidate') status.textContent = phase === 'approach'
              ? copy('Hai mắt có dấu hiệu đổi hướng hội tụ. Kiểm tra điểm mất hội tụ.', 'The eyes show a convergence change. Check for a break.')
              : copy('Hai mắt có dấu hiệu hội tụ lại. Kiểm tra điểm hồi phục.', 'The eyes show a convergence change. Check for recovery.');
            else status.textContent = phase === 'approach'
              ? copy('Đưa mục tiêu lại gần từ từ. Xác nhận khi thấy mất hội tụ.', 'Move the target closer slowly. Confirm if a break occurs.')
              : copy('Đưa mục tiêu ra xa từ từ. Xác nhận khi thấy hồi phục.', 'Move the target away slowly. Confirm if recovery occurs.');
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
