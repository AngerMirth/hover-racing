// Copies the page into dist/ and writes a local test wrapper. Source lives in GitHub, not in the published game.
import { readFileSync, writeFileSync, copyFileSync, cpSync } from 'node:fs';
copyFileSync('src/page.html', 'dist/hover.html');
writeFileSync('dist/test.html', '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style>' + readFileSync('src/page.html', 'utf8'));
cpSync('assets/clips', 'dist/clips', { recursive: true }); // the Handbook's films, published beside the page
cpSync('assets/sound', 'dist/sound', { recursive: true }); // recorded sound, published the same way
cpSync('assets/models', 'dist/models', { recursive: true }); // Quaternius base character (CC0), made by scripts/ubc-pack.py
