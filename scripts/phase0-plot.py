"""Render a Phase 0 landmark CSV as a local SVG with gaps preserved."""
import csv
import math
import sys
from pathlib import Path


def render(source):
    with source.open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    times = [float(row["time_ms"]) for row in rows]
    if len(times) < 2 or not all(map(math.isfinite, times)) or any(a >= b for a, b in zip(times, times[1:])):
        raise ValueError("Expected at least two strictly increasing timestamps")
    width, left, plot_width, height = 850, 85, 740, 95
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 510" font-family="sans-serif">'
             '<rect width="100%" height="100%" fill="white"/>'
             '<text x="85" y="25">Phase 0 | Eye landmarks by video timestamp</text>']
    for index, key in enumerate(("left_x", "left_y", "right_x", "right_y")):
        top = 40 + index * 110
        parts.append(f'<rect x="{left}" y="{top}" width="{plot_width}" height="{height}" fill="#f4f7f8" stroke="#829ab1"/>')
        parts.append(f'<text x="8" y="{top + 22}">{key}</text>')
        parts.append(f'<text x="67" y="{top + 12}">1</text><text x="67" y="{top + height}">0</text>')
        path = []
        connected = False
        for time, row in zip(times, rows):
            raw = row[key]
            if not raw:
                connected = False
                continue
            value = float(raw)
            if not 0 <= value <= 1:
                raise ValueError(f"Invalid normalized landmark: {key}")
            x = left + plot_width * (time - times[0]) / (times[-1] - times[0])
            y = top + height * (1 - value)
            path.append(f'{"L" if connected else "M"}{x:.2f},{y:.2f}')
            connected = True
        parts.append(f'<path d="{" ".join(path)}" fill="none" stroke="#10566a" stroke-width="1.5"/>')
    parts.append(f'<text x="{left}" y="497">{times[0]:.0f} ms</text>')
    parts.append(f'<text x="{left + plot_width}" y="497" text-anchor="end">{times[-1]:.0f} ms</text></svg>')
    return "\n".join(parts)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python scripts/phase0-plot.py trace.csv trace.svg")
    Path(sys.argv[2]).write_text(render(Path(sys.argv[1])), encoding="utf-8")
