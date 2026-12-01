// Copies the page, builds a local test wrapper, and bundles the source so it travels with the published game.
import { readFileSync, writeFileSync, readdirSync, statSync, copyFileSync } from 'node:fs';
copyFileSync('src/page.html', 'dist/hover.html');
writeFileSync('dist/test.html', '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style>' + readFileSync('src/page.html', 'utf8'));
const files = {};
const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p)) walk(`${p}/${f}`); else files[p] = readFileSync(p, 'utf8'); };
['src', 'scripts', 'test', 'package.json', 'tsconfig.json', 'vite.config.mjs', 'README.md'].forEach(walk);
writeFileSync('dist/source.json', JSON.stringify(files, null, 1));
console.log(Object.keys(files).length, 'source files bundled');
