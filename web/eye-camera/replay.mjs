const maxBytes = 12 * 1024 * 1024;
const maxDuration = 90_000;
const maxMarkerAge = .18;

export function replayMarkersAt(samples, time) {
  let low = 0;
  let high = samples.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (samples[middle].time <= time) low = middle + 1;
    else high = middle;
  }
  const sample = samples[low - 1];
  return sample && time - sample.time < maxMarkerAge ? sample.points : [];
}

export function createReplay({ panel, main, video, overlay, status, next, play, seek, copy }) {
  const drawing = overlay.getContext('2d');
  const supported = typeof globalThis.MediaRecorder === 'function' && Boolean(drawing);
  let capture;
  let pending;
  let blobUrl;
  let timer;
  let frame;
  let samples = [];
  seek.setAttribute('aria-label', copy('Tua video', 'Seek video'));
  const playLabel = copy('Phát chậm 0,25×', 'Play at 0.25×');
  play.textContent = playLabel;

  function stopCapture() {
    const current = capture;
    capture = undefined;
    if (!current) return;
    current.recorder.ondataavailable = null;
    current.recorder.onstop = null;
    current.recorder.onerror = null;
    try {
      if (current.recorder.state !== 'inactive') current.recorder.stop();
    } catch { /* The platform may have stopped the input concurrently. */ }
  }

  function dispose() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = undefined;
    stopCapture();
    samples = [];
    if (blobUrl) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(blobUrl);
      blobUrl = undefined;
    }
    panel.hidden = true;
    play.hidden = true;
    seek.hidden = true;
    seek.value = '0';
    delete main.dataset.replay;
    const complete = pending;
    pending = undefined;
    complete?.();
  }

  function start(stream) {
    if (!supported) return;
    try {
      const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 800_000 });
      const recording = { recorder, started: performance.now(), chunks: [], bytes: 0, samples: [] };
      capture = recording;
      recorder.ondataavailable = event => {
        if (capture !== recording || !event.data.size) return;
        recording.bytes += event.data.size;
        if (recording.bytes > maxBytes || performance.now() - recording.started > maxDuration) {
          stopCapture();
          if (pending) status.textContent = copy('Video vượt giới hạn xem lại. Bạn vẫn có thể xem kết quả.', 'The recording exceeded the replay limit. Your results are available.');
          return;
        }
        recording.chunks.push(event.data);
      };
      recorder.onerror = () => stopCapture();
      recorder.start(1000);
    } catch { stopCapture(); }
  }

  function sample(now, points) {
    if (capture?.recorder.state !== 'recording') return;
    if (now - capture.started > maxDuration) { stopCapture(); return; }
    capture.samples.push({ time: Math.max(0, (now - capture.started) / 1000), points });
  }

  function show(recording) {
    if (!pending) return;
    clearTimeout(timer);
    if (!recording.chunks.length) {
      status.textContent = copy('Video chưa sẵn sàng. Bạn vẫn có thể xem kết quả.', 'The replay is unavailable. Your results are available.');
      return;
    }
    try {
      blobUrl = URL.createObjectURL(new Blob(recording.chunks, { type: recording.recorder.mimeType || recording.chunks[0].type }));
      recording.chunks.length = 0;
      samples = recording.samples;
      video.src = blobUrl;
      video.playbackRate = .25;
      video.hidden = false;
      play.hidden = false;
      status.textContent = copy('Video chỉ có ở màn này. Vòng màu hiển thị vị trí mống mắt ước tính.', 'This video is temporary. The circles show estimated iris positions.');
    } catch {
      status.textContent = copy('Không mở được video. Bạn vẫn có thể xem kết quả.', 'The replay could not be opened. Your results are available.');
    }
  }

  function draw() {
    if (!blobUrl || !video.videoWidth) return;
    if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
    }
    drawing.clearRect(0, 0, overlay.width, overlay.height);
    for (const { x, y, color } of replayMarkersAt(samples, video.currentTime)) {
      drawing.beginPath();
      drawing.strokeStyle = color;
      drawing.lineWidth = 3;
      drawing.arc(x * overlay.width, y * overlay.height, 6, 0, Math.PI * 2);
      drawing.stroke();
    }
  }
  function animate() {
    draw();
    frame = video.paused || video.ended || !blobUrl ? undefined : requestAnimationFrame(animate);
  }

  video.addEventListener('loadeddata', draw);
  video.addEventListener('seeked', draw);
  video.addEventListener('durationchange', () => {
    if (!pending || !Number.isFinite(video.duration) || video.duration <= 0) return;
    seek.max = String(video.duration);
    seek.hidden = false;
  });
  video.addEventListener('timeupdate', () => { seek.value = String(video.currentTime); });
  seek.addEventListener('input', () => { if (blobUrl) video.currentTime = Number(seek.value); });
  video.addEventListener('playing', () => {
    play.textContent = copy('Tạm dừng', 'Pause');
    if (frame === undefined) animate();
  });
  video.addEventListener('pause', () => {
    cancelAnimationFrame(frame);
    frame = undefined;
    play.textContent = playLabel;
    draw();
  });
  play.addEventListener('click', () => {
    if (!blobUrl) return;
    if (!video.paused) { video.pause(); return; }
    if (video.ended) video.currentTime = 0;
    video.playbackRate = .25;
    void video.play().catch(() => {
      status.textContent = copy('Không phát được video. Bạn vẫn có thể xem kết quả.', 'The video could not be played. Your results are available.');
    });
  });
  video.addEventListener('error', () => {
    if (!pending) return;
    play.hidden = true;
    seek.hidden = true;
    status.textContent = copy('Thiết bị không phát được video này. Bạn vẫn có thể xem kết quả.', 'This device could not play the recording. Your results are available.');
  });
  next.addEventListener('click', dispose);

  function finish(complete) {
    pending = complete;
    panel.hidden = false;
    video.hidden = true;
    main.dataset.replay = 'true';
    next.focus();
    const recording = capture;
    if (!recording || recording.recorder.state === 'inactive') {
      status.textContent = copy('Video chưa sẵn sàng. Bạn vẫn có thể xem kết quả.', 'The replay is unavailable. Your results are available.');
      return;
    }
    status.textContent = copy('Đang chuẩn bị video…', 'Preparing the replay…');
    timer = setTimeout(() => {
      stopCapture();
      status.textContent = copy('Video chưa sẵn sàng. Bạn vẫn có thể xem kết quả.', 'The replay is unavailable. Your results are available.');
    }, 4000);
    recording.recorder.onstop = () => {
      if (capture !== recording) return;
      capture = undefined;
      show(recording);
    };
    try { recording.recorder.stop(); }
    catch {
      clearTimeout(timer);
      stopCapture();
      status.textContent = copy('Video chưa sẵn sàng. Bạn vẫn có thể xem kết quả.', 'The replay is unavailable. Your results are available.');
    }
  }

  return { supported, start, sample, finish, dispose };
}
