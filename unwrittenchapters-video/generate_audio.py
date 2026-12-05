#!/usr/bin/env python3
"""
Generate the 30.0s upbeat music + UI SFX mix (no voiceover, no subtitles)
for the 3-word showcase (Paste. Customize. View.) and emit timeline.json.
Uses audio/bgm.mp3 if present, otherwise synthesizes a 124 BPM track via generate_bgm.py.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
from generate_bgm import generate_upbeat_bgm

BASE_DIR = Path(__file__).resolve().parent
AUDIO_DIR = BASE_DIR / "audio"
MASTER_AUDIO_PATH = AUDIO_DIR / "master_audio.mp3"
TIMELINE_PATH = BASE_DIR / "timeline.json"

FPS = 24
DURATION = 30.0

ACTS = [
    {"id": "paste", "label": "Paste.", "start": 0.0, "end": 8.5},
    {"id": "customize", "label": "Customize.", "start": 8.5, "end": 17.0},
    {"id": "view", "label": "View.", "start": 17.0, "end": 26.5},
    {"id": "outro", "label": "UnwrittenChapters", "start": 26.5, "end": 30.0},
]

SFX_EVENTS = [
    {"time": 4.00, "type": "click", "actId": "paste"},
    {"time": 6.40, "type": "click", "actId": "paste"},
    {"time": 6.65, "type": "chime", "actId": "paste"},
    {"time": 11.10, "type": "click", "actId": "customize"},
    {"time": 12.30, "type": "click", "actId": "customize"},
    {"time": 13.50, "type": "click", "actId": "customize"},
    {"time": 14.40, "type": "click", "actId": "customize"},
    {"time": 15.60, "type": "chime", "actId": "customize"},
    {"time": 16.50, "type": "click", "actId": "customize"},
    {"time": 20.40, "type": "click", "actId": "view"},
    {"time": 22.60, "type": "chime", "actId": "view"},
    {"time": 23.50, "type": "click", "actId": "view"},
    {"time": 25.20, "type": "click", "actId": "view"},
    {"time": 25.80, "type": "chime", "actId": "view"},
    {"time": 26.60, "type": "chime", "actId": "outro"},
]


def get_ffmpeg_exe() -> str:
    return imageio_ffmpeg.get_ffmpeg_exe()


def measure_audio_duration(ffmpeg_exe: str, path: Path) -> float:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not match:
        raise RuntimeError(f"Could not read duration for {path}\n{proc.stderr}")
    hrs, mins, secs = int(match.group(1)), int(match.group(2)), float(match.group(3))
    return hrs * 3600.0 + mins * 60.0 + secs


def mix_master_audio(ffmpeg_exe: str, bgm_path: Path) -> None:
    print(f"Mixing {bgm_path.name} + {len(SFX_EVENTS)} UI SFX into {MASTER_AUDIO_PATH.name} ...")
    cmd: list[str] = [ffmpeg_exe, "-y", "-i", str(bgm_path)]

    for ev in SFX_EVENTS:
        if ev["type"] == "chime":
            expr = "(0.38*sin(2*PI*659.25*t)+0.28*sin(2*PI*987.77*t))*exp(-13*t)"
            dur = "0.24"
        else:
            expr = "0.50*sin(2*PI*1050*t*exp(-20*t))*exp(-95*t)"
            dur = "0.045"
        cmd.extend(["-f", "lavfi", "-i", f"aevalsrc='{expr}':s=44100:d={dur}"])

    filter_parts: list[str] = []
    mix_labels: list[str] = ["[bgm]"]

    fade_out_start = DURATION - 1.35
    filter_parts.append(
        f"[0:a]aformat=sample_rates=44100:channel_layouts=stereo,"
        f"atrim=0:{DURATION:.3f},volume=0.84,"
        f"afade=t=in:st=0:d=0.20,afade=t=out:st={fade_out_start:.3f}:d=1.35[bgm]"
    )

    for idx, ev in enumerate(SFX_EVENTS, start=1):
        delay_ms = max(0, int(round(ev["time"] * 1000)))
        vol = "0.18" if ev["type"] == "chime" else "0.22"
        lbl = f"[sfx{idx}]"
        filter_parts.append(
            f"[{idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
            f"adelay={delay_ms}:all=1,volume={vol}{lbl}"
        )
        mix_labels.append(lbl)

    total_inputs = len(mix_labels)
    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={total_inputs}:duration=longest:"
        f"dropout_transition=0:normalize=0,alimiter=limit=0.95,atrim=0:{DURATION:.3f}[outa]"
    )

    cmd.extend(
        [
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            "[outa]",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            "-ar",
            "44100",
            "-ac",
            "2",
            str(MASTER_AUDIO_PATH),
        ]
    )

    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        print(proc.stderr, file=sys.stderr)
        raise RuntimeError(f"FFmpeg mix failed ({proc.returncode})")


def main() -> int:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    ffmpeg_exe = get_ffmpeg_exe()

    custom_bgm = AUDIO_DIR / "bgm.mp3"
    if custom_bgm.exists() and custom_bgm.stat().st_size > 10_000:
        bgm_path = custom_bgm
        print(f"Using custom BGM: {bgm_path}")
    else:
        bgm_path = generate_upbeat_bgm(AUDIO_DIR / "bgm_synth.wav", DURATION)
        print(f"Synthesized upbeat 124 BPM BGM: {bgm_path}")

    mix_master_audio(ffmpeg_exe, bgm_path)

    timeline = {
        "fps": FPS,
        "duration": DURATION,
        "mode": "music-only",
        "acts": ACTS,
        "cues": [],
        "sfx": SFX_EVENTS,
    }
    TIMELINE_PATH.write_text(json.dumps(timeline, indent=2), encoding="utf-8")

    measured = measure_audio_duration(ffmpeg_exe, MASTER_AUDIO_PATH)
    print(f"Wrote {TIMELINE_PATH} (duration={DURATION:.2f}s, fps={FPS})")
    print(f"Mixed {MASTER_AUDIO_PATH} (measured={measured:.2f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
