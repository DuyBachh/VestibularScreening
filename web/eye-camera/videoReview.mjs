import { eyePosition } from './calibration.mjs?v=8';

export function videoResult(samples, durationMs) {
  const trace = [];
  const speeds = [[], []];
  let last;
  let valid = 0;
  for (const { time, x, y } of samples) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || time >= durationMs) {
      last = undefined;
      continue;
    }
    valid++;
    const bin = Math.floor(time / 500);
    if (trace.at(-1)?.[0] !== bin) trace.push([bin, Math.round(x * 1000), Math.round(y * 1000)]);
    const delta = last ? time - last.time : 0;
    if (delta >= 100 && delta <= 350) {
      speeds[0].push(Math.abs(x - last.x) * 1000 / delta);
      speeds[1].push(Math.abs(y - last.y) * 1000 / delta);
    }
    last = { time, x, y };
  }
  const median = values => {
    if (values.length < 4) return null;
    const sorted = values.sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const value = (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
    return Math.round(value * 1000) / 1000;
  };
  return {
    durationMs, total: samples.length, valid, latencyMs: null, validCues: 0, cues: 0, trace,
    metrics: { videoXSpeed: median(speeds[0]), videoYSpeed: median(speeds[1]) },
  };
}

function waitFor(video, event, signal, action, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, done);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
    };
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error(`Video ${event} unavailable`)); };
    const timer = setTimeout(fail, timeoutMs);
    video.addEventListener(event, done, { once: true });
    video.addEventListener('error', fail, { once: true });
    signal.addEventListener('abort', fail, { once: true });
    if (signal.aborted) { fail(); return; }
    try { action(); } catch { fail(); }
  });
}

export function setupVideoReview({ copy, openDetector, publish }) {
  const main = document.querySelector('main');
  const panel = document.querySelector('#video-review');
  const video = document.querySelector('#review-clip');
  const input = document.querySelector('#review-file');
  const status = document.querySelector('#review-status');
  const cancel = document.querySelector('#review-cancel');
  main.dataset.video = 'true';
  panel.hidden = false;
  document.querySelector('#review-title').textContent = copy('Phân tích video đã quay', 'Analyze a recorded video');
  document.querySelector('#review-intro').textContent = copy(
    'Chọn video thấy rõ hai mắt, dài tối đa 60 giây. App chỉ lưu số liệu và đồ thị khi bạn chọn lưu.',
    'Choose a clip showing both eyes, up to 60 seconds. Saving keeps the measurements and chart.',
  );
  document.querySelector('#review-label').textContent = copy('Chọn video', 'Choose video');
  cancel.textContent = copy('Hủy phân tích', 'Cancel analysis');
  let active;
  const stop = () => active?.abort();
  cancel.addEventListener('click', stop);
  addEventListener('pagehide', stop);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file || active) return;
    if (file.size > 120 * 1024 * 1024) {
      status.textContent = copy('Video cần dưới 120 MB.', 'Choose a file under 120 MB.');
      input.value = '';
      return;
    }
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    input.disabled = true;
    cancel.hidden = false;
    let detector;
    let url;
    let result;
    try {
      status.textContent = copy('Đang mở video…', 'Opening clip…');
      url = URL.createObjectURL(file);
      await waitFor(video, 'loadeddata', signal, () => { video.src = url; video.load(); });
      const durationMs = Math.floor(video.duration * 1000);
      if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 60000) {
        status.textContent = copy('Chọn video dài từ 1 đến 60 giây.', 'Choose a clip between 1 and 60 seconds.');
        return;
      }
      status.textContent = copy('Đang tải mô hình theo dõi mắt…', 'Loading the eye-tracking model…');
      detector = await openDetector();
      const samples = [];
      for (let time = 50; time < durationMs; time += 200) {
        if (signal.aborted) throw new Error('Analysis aborted');
        await waitFor(video, 'seeked', signal, () => { video.currentTime = time / 1000; }, 3000);
        const timestamp = Math.round(video.currentTime * 1000);
        if (samples.length && timestamp <= samples.at(-1).time) continue;
        const landmarks = detector.detectForVideo(video, timestamp).faceLandmarks[0];
        samples.push({ time: timestamp, x: eyePosition(landmarks), y: eyePosition(landmarks, true) });
        if (time % 1000 === 50) status.textContent = copy(
          `Đang phân tích ${Math.floor(100 * time / durationMs)}%`, `Analyzing ${Math.floor(100 * time / durationMs)}%`,
        );
      }
      result = videoResult(samples, durationMs);
      status.textContent = result.valid
        ? copy('Đã phân tích xong.', 'Analysis complete.')
        : copy('Chưa thấy rõ cả hai mắt. Hãy chọn video khác.', 'Both eyes could not be tracked. Choose another clip.');
    } catch {
      status.textContent = signal.aborted ? copy('Đã hủy phân tích.', 'Analysis cancelled.')
        : copy('Không phân tích được video. Hãy thử video MOV hoặc MP4 khác.', 'Could not analyze this clip. Try another MOV or MP4 file.');
    } finally {
      try { detector?.close(); } catch { /* Still release the selected file. */ }
      video.removeAttribute('src');
      video.load();
      if (url) URL.revokeObjectURL(url);
      input.value = '';
      input.disabled = false;
      cancel.hidden = true;
      active = undefined;
    }
    if (result?.valid && !signal.aborted) publish(result);
  });
  return stop;
}
