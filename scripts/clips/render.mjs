/**
 * Re-renders the Handbook's lesson clips into public clips/: node scripts/clips/render.mjs [names...]
 * Needs Playwright's Chromium, ffmpeg and @fontsource/chakra-petch (npm install --no-save). `--try` writes a few stills instead, to check framing.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), trial = args.includes('--try'), names = args.filter((a) => a !== '--try');
const POSTER = { drive: 120, ride: 60, pit: 60, limits: 75 };
const work = mkdtempSync(join(tmpdir(), 'clips-')), site = join(work, 'site');
execFileSync('npx', ['vite', 'build', 'scripts/clips', '--base', './', '--outDir', site, '--emptyOutDir', '--logLevel', 'warn'], { stdio: 'inherit' });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const server = createServer((req, res) => { const p = join(site, req.url === '/' ? 'index.html' : req.url.split('?')[0]); try { res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }); res.end(readFileSync(p)); } catch { res.writeHead(404); res.end(); } }).listen(0);
const browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForFunction(() => window.clips); await page.evaluate(() => window.clips.ready);
mkdirSync('assets/clips', { recursive: true });
for (const name of names.length ? names : Object.keys(POSTER)) {
  const dir = join(work, name); mkdirSync(dir);
  await page.evaluate((n) => window.clips.begin(n), name);
  let n = 0; const from = Date.now();
  for (;; n++) {
    const data = await page.evaluate((skip) => window.clips.next(skip), trial && n % 45 !== 30);
    if (data === null) break; if (!data) continue;
    const jpg = Buffer.from(data.split(',')[1], 'base64');
    writeFileSync(trial ? join('assets/clips', `try-${name}-${n}.jpg`) : join(dir, `${String(n).padStart(4, '0')}.jpg`), jpg);
    if (!trial && n === POSTER[name]) writeFileSync(`assets/clips/${name}.jpg`, jpg);
  }
  if (!trial) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '30', '-i', join(dir, '%04d.jpg'), '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-row-mt', '1', '-pix_fmt', 'yuv420p', `assets/clips/${name}.webm`]);
  console.log(name, n, 'frames', Math.round((Date.now() - from) / 1000), 's');
}
await browser.close(); server.close(); rmSync(work, { recursive: true, force: true });
