#!/usr/bin/env python3
"""Cuts the engine loops in assets/sound/engine.mp3 out of a recording of a race car.
Usage: python3 scripts/engine-loops.py recording.mp3
Each stretch is held at one pitch, made to go round without a seam, and padded on both sides with its own
continuation, so that the game can loop exactly one period of it however the MP3 decoder shifts it."""
import subprocess, sys, numpy as np

SR, PAD = 44100, 4410
# name, from and to (seconds in the recording), the band its loudest note sits in, and how many times the engine's note that is
TAKES = [('low', 18.35, 20.75, (150, 700), 1), ('mid', 25.8, 29.3, (150, 700), 1), ('high', 31.95, 33.65, (850, 1450), 2)]

def pitch_track(m, lo, hi, n=8192, hop=1024):
    at, hz = [], []
    for i in range(0, len(m) - n, hop):
        X = np.abs(np.fft.rfft(m[i:i + n] * np.hanning(n), 4 * n)); f = SR / (4 * n)
        a, b = int(lo / f), int(hi / f); k = a + int(np.argmax(X[a:b]))
        y0, y1, y2 = np.log(X[k - 1:k + 2] + 1e-12); k += 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 - 1e-12)
        at.append(i + n / 2); hz.append(k * f)
    return np.array(at), np.array(hz)

def steady(x, band):
    """resample so that the loudest note does not wander"""
    m = x.mean(1)
    _, rough = pitch_track(m, *band); mid = np.median(rough)
    at, hz = pitch_track(m, mid * 0.86, mid * 1.16); ref = float(np.median(hz))
    hz = np.convolve(np.pad(hz, 2, 'edge'), np.ones(5) / 5, 'valid')
    speed = np.interp(np.arange(len(x)), at, hz) / ref           # >1 where it ran high
    phase = np.concatenate([[0], np.cumsum(speed)])[:-1]         # how far the engine had turned by each sample
    pos = np.interp(np.arange(int(phase[-1])), phase, np.arange(len(x)))
    return np.stack([np.interp(pos, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1), ref

def even(x, secs=0.2):
    n = int(secs * SR); p = np.convolve(np.pad((x ** 2).mean(1), n, 'reflect'), np.ones(n) / n, 'same')[n:-n]
    return x * (np.sqrt(np.median(p)) / np.sqrt(p + 1e-12))[:, None]

def loop(x, fade=0.3):
    """the length at which the sound best repeats itself, then the two ends faded into each other"""
    f, m = int(fade * SR), x.mean(1); head = m[:f]
    def fit(n): t = m[n:n + f]; return float(np.dot(head, t) / (np.linalg.norm(head) * np.linalg.norm(t) + 1e-12))
    n = max(range(len(x) - f - 6000, len(x) - f), key=fit)
    u = np.linspace(0, 1, f)[:, None]; out = x[:n].copy()
    # in step where the two ends agree (a plain fade), by power where they do not
    k = max(0.0, fit(n)); a, b = np.cos(u * np.pi / 2), np.sin(u * np.pi / 2)
    wa, wb = k * (1 - u) + (1 - k) * a, k * u + (1 - k) * b
    out[:f] = x[n:n + f] * wa + x[:f] * wb
    return out, k

raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
src = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
parts, table, at = [], [], 0
for name, t0, t1, band, times in TAKES:
    held, ref = steady(src[int(t0 * SR):int(t1 * SR)], band)
    ref /= times
    if name == 'mid': held = even(held)                          # the one held for minutes at top speed: no swells
    out, fit = loop(held)
    out *= 0.17 / np.sqrt(np.mean(out ** 2))
    out = np.tanh(out / 0.9) * 0.9                               # no stray peak clips
    padded = np.concatenate([out[-PAD:], out, out[:PAD]])
    table.append((name, round((at + PAD) / SR, 5), round(len(out) / SR, 5), round(ref)))
    parts.append(padded); at += len(padded)
    print(f'{name:5s} note {ref:6.1f} Hz  loop {len(out) / SR:.3f} s  ends agree {fit:.2f}  peak {np.abs(out).max():.2f}')
allp = np.concatenate(parts).astype(np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '160k', '-map_metadata', '-1', 'assets/sound/engine.mp3'], input=allp.tobytes(), check=True)
for row in table: print("  %s: { at: %s, secs: %s, note: %s }," % row)
