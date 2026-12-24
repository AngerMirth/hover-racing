#!/usr/bin/env python3
"""Cuts assets/sound/air.mp3 (emitters, turbine, wind) out of four recordings.
Usage: python3 scripts/air-loops.py emitter_hum.mp3 emitter_strain.mp3 turbine_idle.mp3 wind.mp3
Each loop's end is faded into its start and padded with its own continuation, as in engine-loops.py."""
import subprocess, sys, numpy as np

SR, PAD = 44100, 4410
#          name,    from,  to, seconds of fade, lowest note kept (Hz), evened out
TAKES = [('hum',     1.0, 12.5, 1.0, 38, True),
         ('strain',  0.9,  7.8, 0.8, 38, False),
         ('turbine', 60.0, 68.0, 1.0, 30, True),
         ('wind',    3.0, 27.0, 2.0, 45, False)]

def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)

def highpass(x, hz):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(F * np.clip((f - hz * 0.6) / (hz * 0.4), 0, 1)[:, None], len(x), axis=0)

def even(x, secs=0.35):
    """take out slow swells: what is heard for minutes on end must not breathe"""
    n = int(secs * SR); p = np.convolve(np.pad((x ** 2).mean(1), n, 'reflect'), np.ones(n) / n, 'same')[n:-n]
    return x * (np.sqrt(np.median(p)) / np.sqrt(p + 1e-12))[:, None]

parts, table, at = [], [], 0
for path, (name, t0, t1, fade, low, level) in zip(sys.argv[1:], TAKES):
    x = highpass(read(path)[int(t0 * SR):int(t1 * SR)], low)
    if level: x = even(x)
    f = int(fade * SR); n = len(x) - f; u = np.linspace(0, 1, f)[:, None] * np.pi / 2
    out = x[:n].copy(); out[:f] = x[n:] * np.cos(u) + x[:f] * np.sin(u)
    # a recording that is the same in both ears is given a second ear: the same loop, half a turn on
    if np.corrcoef(out[:, 0], out[:, 1])[0, 1] > 0.9: out[:, 1] = np.roll(out[:, 0], n // 2)
    out *= 0.17 / np.sqrt(np.mean(out ** 2))
    out = np.tanh(out / 0.9) * 0.9
    parts.append(np.concatenate([out[-PAD:], out, out[:PAD]]))
    table.append((name, round((at + PAD) / SR, 5), round(n / SR, 5))); at += n + 2 * PAD
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '128k', '-map_metadata', '-1', 'assets/sound/air.mp3'],
               input=np.concatenate(parts).astype(np.float32).tobytes(), check=True)
for row in table: print('  %s: { at: %s, secs: %s },' % row)
