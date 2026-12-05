#!/usr/bin/env python3
"""
Generate a cheerful, upbeat 124 BPM melodic indie-pop background track (30.0s)
for the UnwrittenChapters showcase using NumPy and stdlib wave.
Progression: Cmaj7 -> Gadd9 -> Am7 -> Fmaj7, resolving cleanly on Cmaj9.
"""

from pathlib import Path
import wave
import numpy as np

SAMPLE_RATE = 44100
BPM = 124.0
BEAT_SEC = 60.0 / BPM  # ~0.48387s


def synth_epiano_note(freq: float, dur: float, amp: float) -> np.ndarray:
    n = int(round(dur * SAMPLE_RATE))
    if n <= 0:
        return np.zeros(0, dtype=np.float64)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    # Warm Rhodes-style timbre + subtle bell attack transient
    attack = np.minimum(1.0, t / 0.008)
    body_env = attack * np.exp(-t * 2.6)
    tine_env = attack * np.exp(-t * 22.0)
    wave_sig = (
        0.65 * np.sin(2.0 * np.pi * freq * t)
        + 0.24 * np.sin(2.0 * np.pi * freq * 2.0 * t)
        + 0.09 * np.sin(2.0 * np.pi * freq * 3.0 * t)
    ) * body_env + 0.16 * np.sin(2.0 * np.pi * freq * 4.0 * t) * tine_env
    # Gentle tail fade to avoid clicks
    fade_n = min(n, int(0.025 * SAMPLE_RATE))
    if fade_n > 0:
        wave_sig[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)
    return wave_sig * amp


def synth_pluck(freq: float, dur: float, amp: float) -> np.ndarray:
    n = int(round(dur * SAMPLE_RATE))
    if n <= 0:
        return np.zeros(0, dtype=np.float64)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    attack = np.minimum(1.0, t / 0.005)
    env = attack * np.exp(-t * 8.5)
    sig = (
        0.72 * np.sin(2.0 * np.pi * freq * t)
        + 0.22 * np.sin(2.0 * np.pi * freq * 2.0 * t)
        + 0.06 * np.sin(2.0 * np.pi * freq * 3.0 * t)
    ) * env
    return sig * amp


def synth_bass(freq: float, dur: float, amp: float) -> np.ndarray:
    n = int(round(dur * SAMPLE_RATE))
    if n <= 0:
        return np.zeros(0, dtype=np.float64)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    attack = np.minimum(1.0, t / 0.012)
    env = attack * np.exp(-t * 4.2)
    sig = (0.80 * np.sin(2.0 * np.pi * freq * t) + 0.20 * np.sin(2.0 * np.pi * freq * 2.0 * t)) * env
    fade_n = min(n, int(0.015 * SAMPLE_RATE))
    if fade_n > 0:
        sig[-fade_n:] *= np.linspace(1.0, 0.0, fade_n)
    return sig * amp


def synth_kick(amp: float) -> np.ndarray:
    dur = 0.22
    n = int(dur * SAMPLE_RATE)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    freq = 48.0 + 95.0 * np.exp(-t * 38.0)
    phase = 2.0 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    env = np.minimum(1.0, t / 0.003) * np.exp(-t * 16.0)
    return np.sin(phase) * env * amp


def synth_snap(rng: np.random.Generator, amp: float) -> np.ndarray:
    dur = 0.09
    n = int(dur * SAMPLE_RATE)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    noise = rng.standard_normal(n)
    # Simple 1-pole high-pass feel via difference + crisp tonal body
    hp = np.diff(noise, prepend=0.0)
    env = np.minimum(1.0, t / 0.002) * np.exp(-t * 42.0)
    tonal = np.sin(2.0 * np.pi * 1650.0 * t) * np.exp(-t * 55.0) * 0.35
    return (hp * 0.55 + tonal) * env * amp


def synth_shaker(rng: np.random.Generator, amp: float) -> np.ndarray:
    dur = 0.045
    n = int(dur * SAMPLE_RATE)
    t = np.arange(n, dtype=np.float64) / SAMPLE_RATE
    noise = rng.standard_normal(n)
    hp = np.diff(np.diff(noise, prepend=0.0), prepend=0.0)
    env = np.minimum(1.0, t / 0.003) * np.exp(-t * 75.0)
    return hp * 0.22 * env * amp


def add_stereo(buf_l: np.ndarray, buf_r: np.ndarray, sig: np.ndarray, start_sec: float, pan: float = 0.0) -> None:
    start_idx = int(round(start_sec * SAMPLE_RATE))
    if start_idx >= len(buf_l) or len(sig) == 0:
        return
    end_idx = min(len(buf_l), start_idx + len(sig))
    chunk = sig[: end_idx - start_idx]
    gain_l = np.cos((pan + 1.0) * np.pi / 4.0)
    gain_r = np.sin((pan + 1.0) * np.pi / 4.0)
    buf_l[start_idx:end_idx] += chunk * gain_l
    buf_r[start_idx:end_idx] += chunk * gain_r


def generate_upbeat_bgm(output_path: Path, duration: float = 30.0) -> Path:
    total_samples = int(round(duration * SAMPLE_RATE))
    buf_l = np.zeros(total_samples, dtype=np.float64)
    buf_r = np.zeros(total_samples, dtype=np.float64)
    rng = np.random.default_rng(2026)

    # Cmaj7 -> Gadd9 -> Am7 -> Fmaj7 (bright, joyful major-key palette)
    chords = [
        {"bass": 130.81, "notes": [261.63, 329.63, 392.00, 493.88], "arp": [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 659.25]},
        {"bass": 98.00,  "notes": [246.94, 293.66, 392.00, 440.00], "arp": [587.33, 783.99, 880.00, 987.77, 880.00, 783.99, 659.25, 587.33]},
        {"bass": 110.00, "notes": [220.00, 261.63, 329.63, 392.00], "arp": [523.25, 659.25, 783.99, 1046.50, 783.99, 659.25, 523.25, 659.25]},
        {"bass": 87.31,  "notes": [220.00, 261.63, 329.63, 349.23], "arp": [523.25, 698.46, 880.00, 1046.50, 880.00, 698.46, 587.33, 659.25]},
    ]

    kick = synth_kick(0.32)
    snap = synth_snap(rng, 0.19)
    shaker_accent = synth_shaker(rng, 0.085)
    shaker_ghost = synth_shaker(rng, 0.045)

    total_beats = int(duration / BEAT_SEC)
    bar_idx = 0
    for beat in range(total_beats):
        t_beat = beat * BEAT_SEC
        if t_beat >= 27.1:
            break
        bar_idx = beat // 4
        beat_in_bar = beat % 4
        chord = chords[bar_idx % len(chords)]

        # Rhythmic Rhodes stabs on beat 0 and upbeat syncopations
        if beat_in_bar == 0:
            for ni, freq in enumerate(chord["notes"]):
                pan = -0.3 + 0.2 * ni
                add_stereo(buf_l, buf_r, synth_epiano_note(freq, BEAT_SEC * 1.4, 0.14), t_beat, pan=pan)
        if beat_in_bar in (1, 2, 3):
            for ni, freq in enumerate(chord["notes"]):
                pan = 0.25 - 0.16 * ni
                add_stereo(buf_l, buf_r, synth_epiano_note(freq, BEAT_SEC * 0.55, 0.095), t_beat + BEAT_SEC * 0.5, pan=pan)

        # Bouncy bassline on beats 0, 1.5, 2, 3
        if beat_in_bar == 0:
            add_stereo(buf_l, buf_r, synth_bass(chord["bass"], BEAT_SEC * 1.1, 0.24), t_beat, pan=0.0)
        elif beat_in_bar == 1:
            add_stereo(buf_l, buf_r, synth_bass(chord["bass"] * 1.5, BEAT_SEC * 0.45, 0.16), t_beat + BEAT_SEC * 0.5, pan=0.0)
        elif beat_in_bar == 2:
            add_stereo(buf_l, buf_r, synth_bass(chord["bass"], BEAT_SEC * 0.85, 0.21), t_beat, pan=0.0)
        elif beat_in_bar == 3:
            add_stereo(buf_l, buf_r, synth_bass(chord["bass"] * 1.25, BEAT_SEC * 0.45, 0.16), t_beat + BEAT_SEC * 0.5, pan=0.0)

        # Bright plucked arpeggio melody on 8th notes
        for sub in (0, 1):
            step_idx = beat_in_bar * 2 + sub
            t_note = t_beat + sub * (BEAT_SEC * 0.5)
            freq = chord["arp"][step_idx % len(chord["arp"])]
            pan = -0.35 if sub == 0 else 0.35
            amp = 0.115 if sub == 0 else 0.085
            add_stereo(buf_l, buf_r, synth_pluck(freq, BEAT_SEC * 0.52, amp), t_note, pan=pan)

        # Crisp light groove (Kick on 0/2, Snap on 1/3, Shaker on 16ths)
        if beat_in_bar in (0, 2):
            add_stereo(buf_l, buf_r, kick, t_beat, pan=0.0)
        else:
            add_stereo(buf_l, buf_r, snap, t_beat, pan=0.12)

        for sixteenth in range(4):
            t_sh = t_beat + sixteenth * (BEAT_SEC * 0.25)
            sh = shaker_accent if sixteenth % 2 == 0 else shaker_ghost
            add_stereo(buf_l, buf_r, sh, t_sh, pan=-0.22 if sixteenth % 2 == 0 else 0.22)

    # Final bright resolved Cmaj9 outro chord ringing cleanly from 27.1s -> 30.0s
    outro_t = 27.1
    add_stereo(buf_l, buf_r, kick, outro_t, pan=0.0)
    add_stereo(buf_l, buf_r, synth_bass(130.81, 2.8, 0.22), outro_t, pan=0.0)
    for ni, freq in enumerate([261.63, 329.63, 392.00, 493.88, 587.33]):
        add_stereo(buf_l, buf_r, synth_epiano_note(freq, 2.85, 0.13), outro_t, pan=-0.35 + 0.17 * ni)
    add_stereo(buf_l, buf_r, synth_pluck(1046.50, 1.4, 0.13), outro_t + 0.02, pan=0.25)

    # Gentle stereo shimmer delay on melody/chords
    delay_samples = int(0.18 * SAMPLE_RATE)
    dry_l, dry_r = buf_l.copy(), buf_r.copy()
    buf_l[delay_samples:] += dry_r[:-delay_samples] * 0.18
    buf_r[delay_samples:] += dry_l[:-delay_samples] * 0.18

    # Soft tanh limiting + peak normalization + clean fade in/out
    buf_l = np.tanh(buf_l * 1.15)
    buf_r = np.tanh(buf_r * 1.15)
    peak = max(1e-6, float(max(np.max(np.abs(buf_l)), np.max(np.abs(buf_r)))))
    scale = 0.80 / peak
    buf_l *= scale
    buf_r *= scale

    fade_in = int(0.18 * SAMPLE_RATE)
    fade_out = int(1.40 * SAMPLE_RATE)
    buf_l[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    buf_r[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    buf_l[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    buf_r[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)

    stereo = np.stack([buf_l, buf_r], axis=1)
    pcm16 = np.clip(stereo * 32767.0, -32767, 32767).astype(np.int16)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(output_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm16.tobytes())

    return output_path


if __name__ == "__main__":
    out = Path(__file__).resolve().parent / "audio" / "bgm_synth.wav"
    generate_upbeat_bgm(out, 30.0)
    print(f"Generated upbeat 124 BPM track -> {out}")
