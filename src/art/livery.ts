import type { CarBuild } from '../core/types.ts';
import { LIVERIES } from '../core/build.ts';
import { canvas, rng } from './kit.ts';
import { companyNamed, drawLogo } from './logos.ts';

type C = CanvasRenderingContext2D;
const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";
const SPONSORS = ['OKKA', 'HALVERSEN', 'VANTA CELL', 'MERIDIAN', 'KITE&CO', 'NOVA TEU'];

function words(c: C, t: string, x: number, y: number, size: number, fill: string, italic = true, maxW?: number) {
  c.font = `${italic ? 'italic ' : ''}700 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = fill; c.fillText(t, x, y, maxW);
}
/** a sponsor's place on the paintwork: its badge if it is one of the companies, lettering for anything else (the stock set the rivals wear) */
function mark(c: C, t: string, x: number, y: number, w: number, size: number, fill: string, italic = true) {
  const id = companyNamed(t);
  if (id) drawLogo(c, id, x, y, w, w * 0.31); else words(c, t, x, y, size, fill, italic, w);
}
function poly(c: C, pts: number[][], fill: string) {
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill();
}
function tape(c: C, x: number, y: number, w: number, h: number, a: number, r: () => number) {
  c.save(); c.translate(x, y); c.rotate(a);
  const pts = [[-w / 2, -h / 2]];
  for (let i = 1; i < 8; i++) pts.push([-w / 2 + (w * i) / 8, -h / 2 + r() * 4]);
  pts.push([w / 2, -h / 2], [w / 2 - 8, 0], [w / 2, h / 2]);
  for (let i = 7; i > 0; i--) pts.push([-w / 2 + (w * i) / 8, h / 2 - r() * 4]);
  pts.push([-w / 2, h / 2], [-w / 2 + 7, 0]);
  poly(c, pts, '#a9adab');
  for (let i = 0; i < 9; i++) { c.strokeStyle = r() > 0.5 ? '#c9ccca' : '#868b89'; c.lineWidth = 2; c.beginPath(); c.moveTo(-w / 2 + r() * w, -h / 2); c.lineTo(-w / 2 + r() * w, h / 2); c.stroke(); }
  c.restore();
}
function wear(c: C, w: number, h: number, r: () => number) {
  for (let i = 0; i < 260; i++) { c.strokeStyle = r() > 0.45 ? 'rgba(40,34,28,.45)' : 'rgba(225,220,205,.5)'; c.lineWidth = r() * 2; const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.3) * 70, y + (r() - 0.5) * 10); c.stroke(); }
  for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, s = 10 + r() * 60, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(35,25,15,.28)'); g.addColorStop(1, 'rgba(35,25,15,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); }
}
function seam(c: C, pts: number[][], rivets: boolean) {
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
  if (rivets) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 34); for (let k = 0; k < n; k++) { c.fillStyle = '#3b3a37'; c.beginPath(); c.arc(a[0] + ((b[0] - a[0]) * k) / n + 8, a[1] + ((b[1] - a[1]) * k) / n + 8, 3.5, 0, 7); c.fill(); } }
}

/** Texture for the lofted hull. Local side frame: +x toward the nose, +y toward the ground. */
export function hullTexture(b: CarBuild) {
  const L = LIVERIES[b.livery], r = rng(b.number * 97 + 3), feeder = b.finish === 'feeder';
  // the player's car carries its own sponsors (the major first and biggest); rivals wear the stock set
  const own = (i: number, stock: string) => (b.decals ? b.decals[i] ?? '' : stock);
  return canvas(2048, 1024, (c, w, h) => {
    c.fillStyle = feeder ? '#8d8878' : L.base; c.fillRect(0, 0, w, h);
    if (feeder) {
      [[0.52, 0.0, 0.2, 1, L.base], [0.1, 0.55, 0.22, 0.3, '#59645f'], [0.76, 0.12, 0.13, 0.26, '#a2482f'], [0.3, 0.06, 0.12, 0.22, L.second]].forEach(([x, y, pw, ph, col]) => { c.fillStyle = col as string; c.fillRect((x as number) * w, (y as number) * h, (pw as number) * w, (ph as number) * h); seam(c, [[(x as number) * w, (y as number) * h], [(x as number) * w + (pw as number) * w, (y as number) * h], [(x as number) * w + (pw as number) * w, (y as number) * h + (ph as number) * h]], true); });
    } else {
      // dorsal stripe, belly in woven carbon
      c.fillStyle = L.second; c.fillRect(0, h * 0.455, w, h * 0.09);
      c.fillStyle = L.accent; c.fillRect(0, h * 0.44, w, 6); c.fillRect(0, h * 0.56 - 6, w, 6);
      for (const [y0, y1] of [[0, 0.13], [0.87, 1]]) { c.fillStyle = '#101216'; c.fillRect(0, y0 * h, w, (y1 - y0) * h); for (let y = y0 * h; y < y1 * h; y += 8) for (let x = 0; x < w; x += 16) { c.fillStyle = '#1d2128'; c.fillRect(x + (((y / 8) | 0) % 2) * 8, y, 8, 8); } }
    }
    // The canvas is flipped onto the hull: the lower half of the image is the +x flank.
    for (const plusX of [false, true]) {
      c.save(); c.translate(w * 0.5, h * (plusX ? 0.74 : 0.26)); if (!plusX) c.scale(1, -1);
      const txt = (t: string, x: number, y: number, s: number, f: string, mw?: number) => { c.save(); c.translate(x, y); if (plusX) c.scale(-1, 1); words(c, t, 0, 0, s, f, true, mw); c.restore(); };
      const spot = (t: string, x: number, y: number, mw: number, s: number, f: string) => { if (!t) return; c.save(); c.translate(x, y); if (plusX) c.scale(-1, 1); mark(c, t, 0, 0, mw, s, f); c.restore(); };
      if (feeder) {
        c.rotate(-0.04); c.fillStyle = '#ece6d4'; c.fillRect(-210, -85, 200, 170); txt(String(b.number), -110, 8, 150, '#1b1a18', 180);
        const sticker = b.decals?.[0];
        if (sticker && companyNamed(sticker)) spot(sticker, 265, -9, 240, 32, '#a22b1c'); else { c.fillStyle = '#e7dfc8'; c.fillRect(150, -40, 230, 62); txt(sticker ?? 'PADDY’S PARTS', 265, -9, 32, '#a22b1c', 215); }
        tape(c, 60, 70, 190, 34, 0.5, r); tape(c, 430, -20, 150, 30, -1.2, r); tape(c, -430, 20, 220, 36, 0.12, r);
      } else {
        poly(c, [[-1030, 40], [-420, -20], [260, -70], [900, -10], [1030, 20], [360, 10], [-180, 105], [-1030, 150]], L.second);
        poly(c, [[-1030, 22], [-420, -38], [260, -88], [640, -52], [250, -66], [-420, -14], [-1030, 46]], L.accent);
        poly(c, [[-150, -125], [90, -125], [20, 130], [-220, 130]], L.ink);
        txt(String(b.number), -65, 6, 190, L.second, 220);
        spot(own(0, 'HALVERSEN'), 400, 55, 360, 62, L.second === '#14171d' ? L.ink : L.second);
        spot(own(1, 'OKKA'), -520, 45, 300, 92, L.ink);
        spot(own(2, 'MERIDIAN'), 720, 20, 210, 30, L.ink); spot(own(3, 'NOVA TEU'), -790, 100, 220, 30, L.ink);
        for (const x of [-330, 190, 560]) seam(c, [[x, -150], [x + 36, 150]], false);
      }
      c.restore();
    }
    if (feeder) { for (let i = 1; i < 6; i++) seam(c, [[(i * w) / 6 + r() * 60, 0], [(i * w) / 6 - r() * 60, h]], true); wear(c, w, h, r); }
  });
}

/** Flat panel art (side panels, hood, wing endplates). Drawn once per facing so text reads correctly. */
export function panelTexture(b: CarBuild, variant: number) {
  const L = LIVERIES[b.livery], r = rng(b.number * 31 + variant), feeder = b.finish === 'feeder', names = b.decals ?? SPONSORS;
  const decal = (i: number) => (names.length ? names[i % names.length] : '');
  return canvas(1024, 256, (c, w, h) => {
    if (feeder) {
      c.fillStyle = ['#7d8a86', '#b0552f', '#8d8878'][variant % 3]; c.fillRect(0, 0, w, h);
      seam(c, [[20, 20], [w - 30, 20], [w - 30, h - 30], [20, h - 30], [20, 20]], true);
      c.save(); c.translate(w * 0.42, h / 2); c.rotate(variant % 2 ? 0.05 : -0.07); mark(c, decal(b.decals ? variant : b.number + variant), 0, 0, 380, 76, '#ece6d4', false); c.restore();
      tape(c, w * 0.78, h * 0.4, 230, 44, variant % 2 ? 0.9 : -0.7, r); wear(c, w, h, r);
    } else {
      c.fillStyle = L.base; c.fillRect(0, 0, w, h);
      poly(c, [[0, h], [0, h * 0.62], [w * 0.55, h * 0.2], [w, h * 0.08], [w, h * 0.42], [w * 0.6, h * 0.62], [w * 0.4, h]], L.second);
      poly(c, [[0, h * 0.56], [w * 0.55, h * 0.14], [w, h * 0.03], [w, h * 0.08], [w * 0.55, h * 0.2], [0, h * 0.62]], L.accent);
      mark(c, decal(b.decals ? variant : b.number + variant), w * 0.3, h * 0.3, 380, 84, L.base === '#e9eef2' || L.base === '#f2a900' ? L.second : L.ink);
      mark(c, decal(b.decals ? variant + 1 : b.number + variant + 2), w * 0.76, h * 0.76, 250, 38, L.ink);
    }
  });
}
