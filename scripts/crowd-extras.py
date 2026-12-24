#!/usr/bin/env python3
"""Trims the user's applause and winning cheer into assets/sound/applause.mp3 and win.mp3 (both kept in stereo).

    python3 scripts/crowd-extras.py crowd_background_cheer.mp3 crowd_win.mp3"""
import subprocess, sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'sound'
# the applause without its own fade in and out (the game loops it); the cheer whole, turned down so it cannot clip
for name, path, args in [('applause', sys.argv[1], ['-ss', '1.0', '-to', '7.0']), ('win', sys.argv[2], ['-af', 'volume=-3.5dB'])]:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, *args, '-ar', '44100', '-ac', '2', '-b:a', '128k', str(OUT / f'{name}.mp3')], check=True)
