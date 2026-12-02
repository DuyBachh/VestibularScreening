"""Extract iris landmark estimates from a local video without uploading it."""
import argparse
import csv
import statistics
import sys
import tempfile
from pathlib import Path


def iris_center(landmarks, start):
    ring = landmarks[start:start + 4]
    if len(ring) != 4 or any(not (0 <= p.x <= 1 and 0 <= p.y <= 1) for p in ring):
        return "", ""
    return statistics.mean(p.x for p in ring), 1 - statistics.mean(p.y for p in ring)


def relative_eye_x(landmarks, center, corners, width, height):
    if center[0] == "" or len(landmarks) <= max(corners):
        return ""
    # Project along the eye corner axis in pixels so rotation and image aspect ratio
    # do not change the coordinate. Use image-left to image-right for both eyes.
    a, b = sorted((landmarks[i] for i in corners), key=lambda point: point.x)
    if any(not (0 <= point.x <= 1 and 0 <= point.y <= 1) for point in (a, b)):
        return ""
    dx, dy = (b.x - a.x) * width, (b.y - a.y) * height
    length_squared = dx * dx + dy * dy
    if length_squared < 1:
        return ""
    px = (center[0] - a.x) * width
    py = (1 - center[1] - a.y) * height
    projection = (px * dx + py * dy) / length_squared
    return projection if 0 <= projection <= 1 else ""


def extract(clip, model, output, rotation):
    import av
    import mediapipe as mp
    import numpy as np

    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
        num_faces=2,
    )
    intervals = []
    first = previous = None
    both = count = 0
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            dir=output.parent, prefix=".phase0-", delete=False, mode="w", newline="", encoding="utf-8",
        ) as file:
            temporary = Path(file.name)
            writer = csv.writer(file)
            writer.writerow(["frame", "time_ms", "left_x", "left_y", "right_x", "right_y", "status", "left_eye_x", "right_eye_x"])
            with av.open(str(clip)) as video, mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector:
                if not video.streams.video:
                    raise ValueError("No video stream")
                for index, frame in enumerate(video.decode(video.streams.video[0])):
                    if frame.pts is None or frame.time_base is None:
                        raise ValueError(f"Frame {index} has no presentation timestamp")
                    seconds = frame.pts * frame.time_base
                    if previous is not None:
                        if seconds <= previous:
                            raise ValueError(f"Frame {index} timestamp did not increase")
                        intervals.append(float(seconds - previous) * 1000)
                    if first is None:
                        first = seconds
                    previous = seconds
                    rgb = frame.to_ndarray(format="rgb24")
                    if rotation:
                        rgb = np.ascontiguousarray(np.rot90(rgb, rotation // 90))
                    faces = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)).face_landmarks
                    left = right = ("", "")
                    relative_left = relative_right = ""
                    if not faces:
                        status = "no_face"
                    elif len(faces) > 1:
                        status = "multiple_faces"
                    else:
                        left = iris_center(faces[0], 474)
                        right = iris_center(faces[0], 469)
                        height, width = rgb.shape[:2]
                        relative_left = relative_eye_x(faces[0], left, (362, 263), width, height)
                        relative_right = relative_eye_x(faces[0], right, (33, 133), width, height)
                        status = "both_landmarks" if left[0] != "" and right[0] != "" else "missing_landmark"
                        both += status == "both_landmarks"
                    writer.writerow([index, float(seconds - first) * 1000, *left, *right, status, relative_left, relative_right])
                    count += 1
        if not intervals:
            raise ValueError("At least two decoded frames are required")
        temporary.replace(output)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    median = statistics.median(intervals)
    return count, both, 1000 / median, max(intervals)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("clip", type=Path)
    parser.add_argument("model", type=Path, help="Local face_landmarker.task file")
    parser.add_argument("output", type=Path)
    parser.add_argument("--rotate", type=int, choices=(0, 90, 180, 270), default=0,
                        help="Counterclockwise correction for decoded frames")
    args = parser.parse_args()
    if args.output.resolve() in {args.clip.resolve(), args.model.resolve()}:
        parser.error("Output must differ from the input clip and model")
    if args.output.exists():
        parser.error("Output already exists. Choose a new CSV path.")
    try:
        frames, both, fps, gap = extract(args.clip, args.model, args.output, args.rotate)
    except (ImportError, ValueError, RuntimeError, OSError) as error:
        parser.exit(1, f"Phase 0 failed: {error}\n")
    print(f"frames={frames} both_irises={both} median_fps={fps:.2f} max_gap_ms={gap:.3f}", file=sys.stderr)


if __name__ == "__main__":
    main()
