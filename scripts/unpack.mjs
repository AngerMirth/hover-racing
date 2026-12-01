// node unpack.mjs source.json targetDir
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
const [src, dir = '.'] = process.argv.slice(2);
for (const [p, text] of Object.entries(JSON.parse(readFileSync(src, 'utf8')))) {
  const out = resolve(dir, p); if (!out.startsWith(resolve(dir) + sep)) throw new Error('unsafe path ' + p);
  mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text);
}
