"""Check five-point calibration with a held-out cue on the relative screen axis."""
import argparse
import csv
import json
from pathlib import Path
from statistics import median

import numpy as np

ERROR_LIMIT = 0.20
MAX_EYE_SPREAD = 0.025


def sampling_window(index, settled):
    if not settled:
        return 450, 850
    return (1200, 2000) if index == 5 else (950, 1550)


def assess(times, positions, cues, settled=False):
    observations = []
    for index, cue in enumerate(cues):
        start, end = sampling_window(index, settled)
        samples = positions[(times >= cue["timeMs"] + start) & (times <= cue["timeMs"] + end)]
        valid = samples[np.isfinite(samples) & (samples >= 0) & (samples <= 1)]
        spread = float(np.percentile(valid, 90) - np.percentile(valid, 10)) if len(valid) >= 8 else None
        observations.append({"target": cue["position"], "samples": len(valid),
                             "eye": median(valid) if len(valid) >= 8 else None, "spread": spread})
    if any(row["eye"] is None for row in observations):
        return {"ready": False, "reason": "missing_eye_samples", "observations": observations}
    if settled and any(row["spread"] > MAX_EYE_SPREAD for row in observations):
        return {"ready": False, "reason": "gaze_not_stable", "observations": observations}
    points = observations[:5]
    coordinates = np.array([row["eye"] for row in points])
    targets = np.array([row["target"] for row in points])
    differences = np.diff(coordinates)
    if not (np.all(differences > 0) or np.all(differences < 0)):
        return {"ready": False, "reason": "eye_positions_out_of_order", "observations": observations}
    slope, offset = np.polyfit(coordinates, targets, 1)
    fit_rms = float(np.sqrt(np.mean((coordinates * slope + offset - targets) ** 2)))
    check = observations[5]
    check_error = float(abs(check["eye"] * slope + offset - check["target"]))
    ready = bool(fit_rms <= ERROR_LIMIT and check_error <= ERROR_LIMIT)
    return {"ready": ready, "fitRms": fit_rms, "checkError": check_error,
            "slope": float(slope), "offset": float(offset), "observations": observations}


def check(trace_path, cue_path):
    source = json.loads(cue_path.read_text(encoding="utf-8-sig"))
    cues = source["cues"][:6]
    settled = source.get("settled") is True
    if source["clock"] != "video-relative-ms" or [cue["phase"] for cue in cues] != ["fit"] * 5 + ["check"]:
        raise ValueError("Expected five calibration markers and one independent check marker.")
    if [cue["position"] for cue in cues] != [-1, -.5, 0, .5, 1, .25]:
        raise ValueError("Calibration cue positions do not match the expected sequence.")
    with trace_path.open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    times = np.array([float(row["time_ms"]) for row in rows])
    if len(times) < 2 or not np.all(np.isfinite(times)) or not np.all(np.diff(times) > 0):
        raise ValueError("Eye trace timestamps must be finite and strictly increasing.")
    if cues[0]["timeMs"] < times[0] or cues[-1]["timeMs"] + sampling_window(5, settled)[1] > times[-1]:
        raise ValueError("Calibration markers must be inside the eye recording.")
    result = {}
    for side in ("left", "right"):
        key = f"{side}_eye_x"
        coordinates = np.array([float(row[key]) if row[key] else np.nan for row in rows])
        result[side] = assess(times, coordinates, cues, settled)
    return {"unit": "relative-screen-axis", "errorLimit": ERROR_LIMIT, "eyes": result,
            "ready": all(eye["ready"] for eye in result.values())}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    parser.add_argument("cues", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(check(args.trace, args.cues), indent=2, allow_nan=False))
    except (OSError, ValueError, KeyError) as error:
        parser.exit(1, f"Could not check calibration: {error}\n")
