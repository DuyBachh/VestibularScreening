"""Recover the directional audio cues from a locally recorded video."""
import argparse
import json
from pathlib import Path

import av
import numpy as np

RATE = 8_000
TONES = {880: -1, 1320: 0, 1760: 1}
EXPECTED = [-1, 1, 0, -1, 1, 0, -1]
EXPECTED_TIMES_MS = [0, 1250, 2750, 4000, 5450, 6700, 8200]
CALIBRATION_TONES = [-1, 1, 0, -1, 1, 0]
CALIBRATION_POSITIONS = [-1, -.5, 0, .5, 1, .25]


def candidates(samples, *, purity, dominance, consecutive, min_power=0):
    window, hop = RATE // 50, RATE // 200
    weights = np.hanning(window)
    index = np.arange(window)
    references = np.exp(-2j * np.pi * np.array(list(TONES))[:, None] * index / RATE)
    cues = []
    current = None
    match_count = 0
    for offset in range(0, len(samples) - window + 1, hop):
        chunk = samples[offset:offset + window] * weights
        energy = np.dot(chunk, chunk)
        powers = np.abs(references @ chunk) ** 2
        strongest = int(np.argmax(powers))
        position = None
        if energy > 1e-7 and powers[strongest] > min_power and powers[strongest] > purity * window * energy and powers[strongest] > dominance * (sum(powers) - powers[strongest]):
            position = list(TONES.values())[strongest]
        if position is None or position != current:
            match_count = 0
        current = position
        if position is not None:
            match_count += 1
        if match_count == consecutive:
            time = (offset - (consecutive - 1) * hop + window / 2) * 1000 / RATE
            # Speaker reverberation may briefly split one tone into several detections.
            if not cues or cues[-1]["position"] != position or time - cues[-1]["timeMs"] >= 250:
                cues.append({"timeMs": time, "position": position})
    return cues


def detect(samples, calibrated=False, settled=False):
    calibrated = calibrated or settled
    positions = CALIBRATION_TONES + EXPECTED if calibrated else EXPECTED
    times = EXPECTED_TIMES_MS
    if calibrated:
        hold_ms = 2200 if settled else 1800
        exercise_start_ms = 14200 if settled else 11000
        times = [*[i * hold_ms for i in range(6)], *[exercise_start_ms + t for t in EXPECTED_TIMES_MS]]
    cues = candidates(samples, purity=0.19, dominance=4, consecutive=5)
    if [cue["position"] for cue in cues] != positions:
        cues = candidates(samples, purity=0.06, dominance=1.5, consecutive=3, min_power=0.012)
    if [cue["position"] for cue in cues] != positions:
        raise ValueError(f"Expected {len(positions)} cues in order. Detected: {[cue['position'] for cue in cues]}")
    first = cues[0]["timeMs"]
    if any(abs(cue["timeMs"] - first - expected) > 150 for cue, expected in zip(cues, times)):
        raise ValueError("The sequence does not match the expected cue timing.")
    if calibrated:
        for i, cue in enumerate(cues):
            cue["phase"] = "fit" if i < 5 else "check" if i == 5 else "exercise"
            if i < 6:
                cue["position"] = CALIBRATION_POSITIONS[i]
    return cues


def read_audio(clip):
    with av.open(str(clip)) as container:
        if not container.streams.audio or not container.streams.video:
            raise ValueError("The clip must contain both a video track and an audio track.")
        first_video = next(container.decode(video=0), None)
        if first_video is None or first_video.pts is None:
            raise ValueError("The first video frame has no timestamp.")
        video_start = float(first_video.pts * first_video.time_base)
    with av.open(str(clip)) as container:
        resampler = av.AudioResampler(format="flt", layout="mono", rate=RATE)
        segments = []
        audio_start = None
        count = 0
        for frame in container.decode(audio=0):
            for part in resampler.resample(frame):
                if part.pts is None:
                    raise ValueError("Audio timestamp missing.")
                time = float(part.pts * part.time_base)
                if audio_start is None:
                    audio_start = time
                if abs(time - audio_start - count / RATE) > 0.01:
                    raise ValueError("Discontinuous audio timestamps.")
                samples = part.to_ndarray().ravel()
                segments.append(samples)
                count += len(samples)
    if audio_start is None:
        raise ValueError("No audio samples were decoded.")
    return np.concatenate(segments), (audio_start - video_start) * 1000


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip", type=Path)
    profile = parser.add_mutually_exclusive_group()
    profile.add_argument("--calibrated", action="store_true", help="Read the previous calibration schedule")
    profile.add_argument("--settled", action="store_true", help="Read the current schedule with a longer independent check")
    args = parser.parse_args()
    try:
        samples, offset = read_audio(args.clip)
        cues = detect(samples, calibrated=args.calibrated, settled=args.settled)
        for cue in cues:
            cue["timeMs"] = round(cue["timeMs"] + offset, 3)
        print(json.dumps({"clock": "video-relative-ms", "source": "audio-marker", "settled": args.settled, "cues": cues}, indent=2))
    except (OSError, ValueError, av.FFmpegError) as error:
        parser.exit(1, f"Could not recover cues: {error}\n")


if __name__ == "__main__":
    main()
