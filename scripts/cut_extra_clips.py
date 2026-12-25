#!/usr/bin/env python3
"""从仓库内的 CC0 录音裁出更多爆响和一段哨音，并登记到 public/audio/manifest.json。"""
import array, hashlib, json, math, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVIEW, OUT = ROOT / "public/audio-review", ROOT / "public/audio"
LONG = REVIEW / "409055-firework-display.ogg"
USED = [14.95, 45.75, 213.25, 336.95]

def pick_onsets(count=8):
    """按低频能量突增挑选爆响起点，彼此至少间隔 12 秒。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(LONG), "-af", "lowpass=f=400", "-ac", "1", "-ar", "4000", "-f", "s16le", "-"], check=True, capture_output=True).stdout
    samples, step = array.array("h", raw), 80
    rms = [math.sqrt(sum(x * x for x in samples[i:i + step]) / step) for i in range(0, len(samples) - step, step)]
    scored = []
    for i in range(25, len(rms) - 160):
        before = sum(rms[i - 25:i]) / 25
        peak = max(rms[i:i + 5])
        scored.append((peak - before * 2, i * 0.02))
    chosen = []
    for _, at in sorted(scored, reverse=True):
        if all(abs(at - other) > 12 for other in USED + chosen):
            chosen.append(round(at - 0.04, 2))
        if len(chosen) == count:
            break
    return sorted(chosen)

def cut(source, target, start, duration):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(duration), "-i", str(source), "-af",
        f"afade=t=in:d=0.01,afade=t=out:st={duration - 0.25}:d=0.25", "-c:a", "libvorbis", "-q:a", "5", str(target)], check=True)

manifest = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))
jobs = [(f"display-burst-{n}.ogg", LONG, "409055", start, 3.2) for n, start in enumerate(pick_onsets(), 5)]
jobs.append(("whistle.ogg", REVIEW / "336008-whistle-and-explosion.ogg", "336008", 0.0, 1.14))
sources = {a["id"]: a for a in json.loads((REVIEW / "manifest.json").read_text(encoding="utf-8"))["assets"]}
for name, source, source_id, start, duration in jobs:
    cut(source, OUT / name, start, duration)
    info = sources[int(source_id)]
    manifest["clips"] = [c for c in manifest["clips"] if c["file"] != name] + [{
        "file": name, "source_id": source_id, "source_title": info["name"], "source_url": info["source"],
        "license": "CC0 1.0", "excerpt_start_seconds": start, "excerpt_end_seconds": round(start + duration, 3),
        "duration_seconds": duration, "classification": "按能量/频谱自动裁切，未经人工听辨",
        "sha256": hashlib.sha256((OUT / name).read_bytes()).hexdigest()}]
(OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print([(j[0], j[3]) for j in jobs])
