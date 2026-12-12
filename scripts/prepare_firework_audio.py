#!/usr/bin/env python3
"""Prepare short, traceable clips from the approved Freesound CC0 previews."""
# Workflow trigger marker: publish audio assets after the integration commit.
from __future__ import annotations
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "artifacts" / "freesound-previews"
OUTPUT = ROOT / "public" / "audio"
OUTPUT.mkdir(parents=True, exist_ok=True)

LONG = SOURCE / "409055-firework-display.ogg"
SINGLE = SOURCE / "422079-single-firework.ogg"
if not LONG.is_file() or not SINGLE.is_file():
    raise SystemExit("Required Freesound preview files are missing")

events = [
    ("display-burst-1.ogg", 14.95, 3.2),
    ("display-burst-2.ogg", 45.75, 3.2),
    ("display-burst-3.ogg", 213.25, 3.2),
    ("display-burst-4.ogg", 336.95, 3.2),
]
clips = []
for filename, start, duration in events:
    target = OUTPUT / filename
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(LONG), "-ss", str(start), "-t", str(duration),
        "-af", "afade=t=in:st=0:d=0.035,afade=t=out:st=3.165:d=0.035",
        "-c:a", "libvorbis", "-q:a", "5", str(target)
    ], check=True)
    clips.append({
        "file": filename, "source_id": "409055",
        "source_title": "Firework Display.wav",
        "source_url": "https://freesound.org/people/mike_stranks/sounds/409055/",
        "license": "CC0 1.0", "excerpt_start_seconds": start,
        "excerpt_end_seconds": round(start + duration, 3),
        "duration_seconds": duration,
        "classification": "现场烟花表演录音片段；爆响/余响候选，未经人工听辨",
        "sha256": hashlib.sha256(target.read_bytes()).hexdigest()
    })

single_target = OUTPUT / "single-firework-burst.ogg"
shutil.copyfile(SINGLE, single_target)
clips.append({
    "file": single_target.name, "source_id": "422079",
    "source_title": "single firework.wav",
    "source_url": "https://freesound.org/people/johnnyguitar01/sounds/422079/",
    "license": "CC0 1.0", "excerpt_start_seconds": 0,
    "excerpt_end_seconds": 2.896, "duration_seconds": 2.896,
    "classification": "单次烟花录音；爆响候选，未经人工听辨",
    "sha256": hashlib.sha256(single_target.read_bytes()).hexdigest()
})
manifest = {
    "schema_version": 1,
    "purpose": "FireRealm真实烟花录音短片段",
    "processing": "从CC0 OGG预览音频裁切；长录音片段仅做35ms边缘淡入淡出；未使用AI合成、振荡器或随机噪声；未做变速。",
    "sources": [
        "https://freesound.org/people/mike_stranks/sounds/409055/",
        "https://freesound.org/people/johnnyguitar01/sounds/422079/"
    ],
    "clips": clips,
    "limitations": [
        "全部为44.1kHz双声道OGG Vorbis预览文件，并非原始无损WAV。",
        "长录音裁切点由峰值包络初筛，未经人工听辨；片段类别仅为候选。",
        "目前没有可确认的独立火箭升空/嘶鸣录音，因此不伪造发射声，也不把爆炸声冒充发射声。"
    ]
}
(OUTPUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Prepared {len(clips)} real-recording clips in {OUTPUT}")
