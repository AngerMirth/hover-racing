#!/usr/bin/env python3
"""Cuts the metal-on-metal hits (assets/sound/hits.mp3) and the pit-stop tools (assets/sound/pit.mp3) out of the user's recordings.

    python3 scripts/hit-sounds.py crash_base.mp3 crash_3.mp3 crash_2.mp3 pit_base.mp3 crash_concrete.mp3

The offsets printed are what src/app/clips.ts expects."""
import subprocess, sys
from pathlib import Path
import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'sound'


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def write(name, data):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '112k', str(OUT / name)],
                   input=data.astype(np.float32).tobytes(), check=True)


def cut(d, start, end, fade_out, settle=None, tau=0.14):
    d = d[int(start * SR):int(end * SR)].copy()
    if settle:  # damp the rattles after the blow, so it cannot be taken for a second one
        n = int(settle * SR)
        d[n:] *= np.exp(-np.arange(len(d) - n) / (tau * SR))
    a, b = int(0.003 * SR), int(fade_out * SR)
    d[:a] *= np.linspace(0, 1, a)
    d[-b:] *= np.linspace(1, 0, b) ** 2
    return d * (0.9 / np.abs(d).max())


base, third, second, pit, concrete = (read(p) for p in sys.argv[1:6])
# Every entry is ONE blow. The long recording holds several crashes in a row, so each is cut out on its own.
# Each starts a breath before it lands, so nothing is lost if a decoder shifts it by a few milliseconds.
hits = [('knock', cut(base, 0.03, 0.57, 0.12)), ('crunch', cut(third, 0.05, 0.85, 0.3, settle=0.07)), ('slam', cut(second, 0.18, 0.575, 0.12)),
        ('smash', cut(second, 1.448, 1.82, 0.12)), ('clang', cut(second, 1.866, 2.27, 0.15)), ('bang', cut(second, 2.812, 3.45, 0.3)),
        # the wall itself, heard at the same instant as one of the blows above: a slab giving way, or a shorter crumble
        ('slab', cut(concrete, 0.038, 1.27, 0.35, settle=0.2, tau=0.28)), ('rubble', cut(concrete, 0.465, 1.27, 0.3, settle=0.08, tau=0.22))]
gap, parts, at = np.zeros(int(0.2 * SR)), [], 0.0
for name, d in hits:
    print(f'{name}: at {at:.3f}, secs {len(d) / SR:.3f}')
    parts += [d, gap]
    at += (len(d) + len(gap)) / SR
write('hits.mp3', np.concatenate(parts))
# the busiest stretch of the toolbox recording
tools = cut(pit, 4.55, 14.45, 0.3)
print(f'tools: {len(tools) / SR:.3f} s')
write('pit.mp3', tools)
