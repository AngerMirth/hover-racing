import { INK } from './tokens.ts';
import { rng } from './kit.ts';

/**
 * Painted clutter for the diorama: tools, parts, bins and papers drawn into textures with the same ink as the 3D objects. The camera never moves, so each object is drawn as the camera sees
 * it: a top face with a light-to-dark form gradient, extruded side faces (the thickness, seen from the front-left), and a soft contact shadow cast right and back/down in the key light's
 * direction. Everything is drawn by code (no raster art); one draw call per surface however much is painted on it.
 */
type C = CanvasRenderingContext2D;
type Part = [(c: C) => void, string];
type V2 = [number, number];
const K = { steel: '#aab4c4', steelD: '#59647a', steelL: '#d3dae6', red: '#c8402f', yel: '#f2a900', blue: '#2f6fe0', teal: '#14c4b8', cream: '#f1e4c4', dark: '#2a2d38', wood: '#a8743f', woodD: '#7b522b', plum: '#6a3fa0', green: '#4e9a5a', orange: '#e8742a' };
const SHADOW = 'rgba(14,16,38,.34)';

/** scale a #rrggbb colour (f < 1 darkens, f > 1 lightens); other colour strings pass through */
const mul = (hex: string, f: number) => { if (hex[0] !== '#' || hex.length !== 7) return hex; const n = parseInt(hex.slice(1), 16); const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };

const rr = (x: number, y: number, w: number, h: number, r = Math.min(w, h) * 0.3) => (c: C) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const circ = (x: number, y: number, r: number) => (c: C) => { c.beginPath(); c.arc(x, y, r, 0, 7); };
const hex = (x: number, y: number, r: number) => (c: C) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); };

/**
 * Draws one object. `ext` is where the object's base lies relative to its top face (on a bench: straight down the canvas; on a wall: up and to the left, because the camera is left
 * of the wall's normal); the sides are swept between the two. Order: soft shadow, inked silhouette of the sweep, side fill, top face with ink and a form gradient.
 */
function put(c: C, x: number, y: number, a: number, parts: Part[], lw: number, sh: V2, z = 1, ext: V2 | null = null, shade = 0.72) {
  c.save(); c.shadowColor = SHADOW; c.shadowBlur = 9; c.translate(x + sh[0], y + sh[1]); c.rotate(a); c.scale(z, z); c.fillStyle = SHADOW; for (const [p] of parts) { p(c); c.fill(); } c.restore();
  const n = ext ? Math.max(1, Math.round(Math.hypot(ext[0], ext[1]) / 2)) : 0;
  const layer = (f: number, fn: (p: (c: C) => void, fill: string) => void) => { c.save(); c.translate(x + (ext ? ext[0] * f : 0), y + (ext ? ext[1] * f : 0)); c.rotate(a); c.scale(z, z); c.lineJoin = 'round'; for (const [p, fill] of parts) fn(p, fill); c.restore(); };
  if (ext) {
    for (let i = n; i >= 1; i--) layer(i / n, (p) => { p(c); c.lineWidth = (lw * 1.7) / z; c.strokeStyle = INK; c.stroke(); });
    for (let i = n; i >= 1; i--) layer(i / n, (p, fill) => { p(c); c.fillStyle = mul(fill, shade); c.fill(); });
  }
  layer(0, (p, fill) => { p(c); c.fillStyle = fill; c.fill(); c.lineWidth = lw / z; c.strokeStyle = INK; c.stroke(); });
  c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z);
  for (const [p] of parts) { c.save(); p(c); c.clip(); const ux = Math.cos(-a - 2.35), uy = Math.sin(-a - 2.35), R = 70, g = c.createLinearGradient(ux * R, uy * R, -ux * R, -uy * R); g.addColorStop(0, 'rgba(255,255,255,.32)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(20,18,40,.22)'); c.fillStyle = g; c.fillRect(-R * 2, -R * 2, R * 4, R * 4); c.restore(); }
  c.restore();
}

// ---- objects, each pointing along +x and centred on the origin; s = size scale
const spanner = (s: number, col = K.steel, bg = K.woodD): Part[] => [[rr(-s * 0.5, -s * 0.07, s * 0.85, s * 0.14, s * 0.06), col], [circ(-s * 0.5, 0, s * 0.16), col], [rr(-s * 0.68, -s * 0.07, s * 0.2, s * 0.14, 2), bg], [circ(s * 0.38, 0, s * 0.11), col]];
const driver = (s: number, col = K.red): Part[] => [[rr(-s * 0.5, -s * 0.09, s * 0.34, s * 0.18, s * 0.08), col], [rr(-s * 0.17, -s * 0.03, s * 0.62, s * 0.06, 2), K.steelL]];
const hammer = (s: number): Part[] => [[rr(-s * 0.5, -s * 0.05, s * 0.85, s * 0.1, s * 0.04), K.wood], [rr(s * 0.22, -s * 0.15, s * 0.2, s * 0.3, s * 0.04), K.steelD]];
const pliers = (s: number, col = K.yel): Part[] => [[rr(-s * 0.5, -s * 0.13, s * 0.45, s * 0.1, s * 0.05), col], [rr(-s * 0.5, s * 0.03, s * 0.45, s * 0.1, s * 0.05), col], [rr(-s * 0.08, -s * 0.1, s * 0.38, s * 0.2, s * 0.08), K.steel], [circ(-s * 0.02, 0, s * 0.045), K.steelD]];
const drill = (s: number): Part[] => [[rr(-s * 0.35, -s * 0.12, s * 0.62, s * 0.24, s * 0.08), K.yel], [rr(-s * 0.2, s * 0.08, s * 0.2, s * 0.3, s * 0.05), K.dark], [rr(s * 0.25, -s * 0.07, s * 0.14, s * 0.14, 3), K.steelD], [rr(s * 0.38, -s * 0.02, s * 0.2, s * 0.04, 2), K.steelL]];
const bin = (w: number, h: number, col: string): Part[] => [[rr(-w / 2, -h / 2, w, h, 5), col], [rr(-w / 2, -h / 2, w, h * 0.28, 4), K.cream], [rr(-w * 0.2, h * 0.02, w * 0.4, h * 0.22, 2), K.cream]];
const can = (r: number, col: string): Part[] => [[circ(0, 0, r), col], [circ(0, 0, r * 0.55), K.steelL]];
const paper = (w: number, h: number): Part[] => [[rr(-w / 2, -h / 2, w, h, 2), K.cream], [rr(-w / 2 + 6, -h / 2 + h * 0.2, w - 12, 3, 1), '#c2b79a'], [rr(-w / 2 + 6, -h / 2 + h * 0.4, w - 22, 3, 1), '#c2b79a'], [rr(-w / 2 + 6, -h / 2 + h * 0.6, w - 14, 3, 1), '#c2b79a']];
const tablet = (w: number, h: number): Part[] => [[rr(-w / 2, -h / 2, w, h, 6), K.dark], [rr(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 3), '#2a6e86'], [rr(-w / 2 + 14, -h / 2 + 14, (w - 28) * 0.5, 6, 2), '#6fd3ff'], [rr(-w / 2 + 14, -h / 2 + 28, (w - 28) * 0.7, 6, 2), '#7be0b8']];
const laptop = (w: number): Part[] => [[rr(-w / 2, -w * 0.3, w, w * 0.6, 5), K.steel], [rr(-w / 2 + 7, -w * 0.3 + 7, w - 14, w * 0.6 - 14, 3), '#1d3a4a'], [rr(-w * 0.2, -w * 0.08, w * 0.4, 5, 2), '#6fd3ff'], [rr(-w * 0.28, w * 0.03, w * 0.5, 5, 2), '#7be0b8']];
const mug = (r: number, col: string): Part[] => [[circ(r * 1.1, 0, r * 0.35), col], [circ(0, 0, r), col], [circ(0, 0, r * 0.65), '#3a2a22']];
const coil = (r: number): Part[] => [[circ(0, 0, r), K.dark], [circ(0, 0, r * 0.62), '#4a4f5e'], [circ(0, 0, r * 0.3), K.wood]];
const bolt = (r: number): Part[] => [[hex(0, 0, r), K.steelD], [circ(0, 0, r * 0.4), K.steel]];
const engPart = (r: number): Part[] => [[rr(-r * 1.5, -r * 0.8, r * 3, r * 1.6, r * 0.4), K.steel], [rr(-r * 0.9, -r * 1.0, r * 0.35, r * 2, 3), K.steelD], [rr(r * 0.4, -r * 1.0, r * 0.35, r * 2, 3), K.steelD], [circ(r * 1.1, 0, r * 0.35), K.orange]];
const rag = (r: number): Part[] => [[(c: C) => { c.beginPath(); c.ellipse(0, 0, r, r * 0.65, 0.4, 0, 7); }, K.red]];

/** a bench or table top: a surface colour with grain, then a dense spread of objects that never overlap (`reserved` = fractions of the width left clear for 3D props) */
function scatterTop(c: C, w: number, h: number, seed: number, base: string, kinds: { r: number; d: number; mk: (r: () => number) => Part[] }[], reserved: V2[], Z: number, lw = 5) {
  const r = rng(seed), sh: V2 = [12, -8], placed: { x: number; y: number; r: number }[] = [];
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let y = h / 4; y < h; y += h / 4) { c.strokeStyle = 'rgba(60,34,12,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  for (let i = 0; i < 160; i++) { c.strokeStyle = `rgba(${r() < 0.5 ? '70,40,14' : '255,235,200'},${0.05 + r() * 0.09})`; c.lineWidth = 1 + r() * 2; const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + r() * 180, y + (r() - 0.5) * 6); c.stroke(); }
  for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(40,24,12,.2)'; c.beginPath(); c.ellipse(r() * w, r() * h, 28 + r() * 40, 14 + r() * 18, r(), 0, 7); c.fill(); }
  for (const k of kinds) for (let tries = 0; tries < 70; tries++) {
    const R = k.r * Z, x = R + r() * (w - 2 * R), y = Math.min(h - 40, R * 0.55 + 12 + r() * Math.max(1, h - R * 1.1 - 40)), u = x / w;
    if (reserved.some(([a, b]) => u > a - 0.03 && u < b + 0.03)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.6) < (p.r + R) * 0.6)) continue;
    placed.push({ x, y, r: R }); put(c, x, y, r() * 6.28, k.mk(r), lw, sh, Z, [0, k.d]); break;
  }
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, h - 16, w, 16); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(0, 0, w, h);
}

/** the bench top: wood, stains, and tools and parts lying on it */
export function benchTexture(c: C, w: number, h: number) {
  const kinds: { r: number; d: number; mk: (r: () => number) => Part[] }[] = [];
  const add = (n: number, rad: number, d: number, mk: (r: () => number) => Part[]) => { for (let i = 0; i < n; i++) kinds.push({ r: rad, d, mk }); };
  add(3, 96, 14, (r) => spanner(190, r() < 0.5 ? K.steel : K.steelL)); add(2, 80, 14, (r) => driver(150, r() < 0.5 ? K.red : K.yel)); add(1, 80, 14, () => hammer(170)); add(2, 70, 14, (r) => pliers(140, r() < 0.5 ? K.yel : K.red));
  add(1, 85, 30, () => drill(170)); add(2, 55, 36, (r) => bin(90, 70, r() < 0.5 ? K.blue : K.teal)); add(3, 34, 26, (r) => can(30, r() < 0.5 ? K.red : K.blue)); add(2, 60, 4, () => paper(110, 80)); add(1, 70, 8, () => tablet(140, 100));
  add(1, 38, 26, () => mug(30, K.cream)); add(2, 42, 14, () => coil(40)); add(8, 22, 9, (r) => bolt(14 + r() * 8)); add(2, 62, 26, () => engPart(30)); add(1, 55, 10, () => rag(48)); add(2, 55, 30, () => bin(70, 54, K.plum));
  scatterTop(c, w, h, 77, K.wood, kinds, [[0.08, 0.2], [0.82, 0.9]], 1.75);
}

/** the table in the staff wing: pale laminate with laptops, mugs, papers and a tablet */
export function tableTexture(c: C, w: number, h: number) {
  const kinds: { r: number; d: number; mk: (r: () => number) => Part[] }[] = [];
  const add = (n: number, rad: number, d: number, mk: (r: () => number) => Part[]) => { for (let i = 0; i < n; i++) kinds.push({ r: rad, d, mk }); };
  add(2, 90, 8, () => laptop(150)); add(4, 38, 26, (r) => mug(26, [K.cream, K.red, K.teal, K.yel][Math.floor(r() * 4)])); add(3, 60, 4, () => paper(100, 72)); add(1, 60, 8, () => tablet(120, 86)); add(2, 40, 12, (r) => can(26, r() < 0.5 ? K.green : K.orange)); add(4, 20, 8, () => bolt(12));
  scatterTop(c, w, h, 19, '#cfc8b6', kinds, [], 1.5, 4);
}

/** the rug under the lounge: a dark teal field with a border and a diamond lattice */
export function rugTexture(c: C, w: number, h: number) {
  c.fillStyle = '#1f6c72'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#f2a900'; c.lineWidth = 14; c.strokeRect(26, 26, w - 52, h - 52); c.strokeStyle = '#f1e4c4'; c.lineWidth = 6; c.strokeRect(54, 54, w - 108, h - 108);
  c.strokeStyle = 'rgba(241,228,196,.5)'; c.lineWidth = 4; const s = 64; for (let x = 90; x < w - 90; x += s) for (let y = 90; y < h - 90; y += s) { c.beginPath(); c.moveTo(x, y + s / 2); c.lineTo(x + s / 2, y); c.lineTo(x + s, y + s / 2); c.lineTo(x + s / 2, y + s); c.closePath(); c.stroke(); }
  const r = rng(5); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '10,20,30'},.05)`; c.fillRect(r() * w, r() * h, 3, 3); }
  c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(0, 0, w, h);
}

/** the front of a vending machine: lit header, a glass window with rows of snacks, a keypad and a flap */
export function vendingFront(c: C, w: number, h: number) {
  const r = rng(9), lw = 5; c.fillStyle = '#2a2d38'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f2a900'; c.fillRect(14, 14, w - 28, h * 0.1); c.fillStyle = INK; c.font = `700 ${h * 0.07}px 'Chakra Petch', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SNACKS', w / 2, 14 + h * 0.05);
  const gx = 20, gy = h * 0.15, gw = w * 0.7, gh = h * 0.62; c.fillStyle = '#bfe4f2'; c.fillRect(gx, gy, gw, gh);
  const cols = ['#c8402f', '#2f6fe0', '#f2a900', '#14c4b8', '#6a3fa0', '#4e9a5a'];
  for (let row = 0; row < 5; row++) { const y = gy + 10 + row * (gh / 5); c.fillStyle = '#59647a'; c.fillRect(gx, y + gh / 5 - 14, gw, 6); for (let i = 0; i < 5; i++) { const x = gx + 12 + i * (gw / 5); c.fillStyle = cols[Math.floor(r() * 6)]; c.fillRect(x, y + 6, gw / 5 - 18, gh / 5 - 22); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(x, y + 6, gw / 5 - 18, gh / 5 - 22); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 4, y + 10, 8, gh / 5 - 30); } }
  c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx + gw * 0.5, gy); c.lineTo(gx, gy + gh * 0.45); c.closePath(); c.fill();
  c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(gx, gy, gw, gh);
  for (let i = 0; i < 9; i++) { c.fillStyle = K.steelL; c.fillRect(gx + gw + 18 + (i % 3) * 22, gy + 20 + Math.floor(i / 3) * 26, 16, 18); }
  c.fillStyle = '#1d3a4a'; c.fillRect(gx + gw + 14, gy + 110, 72, 26); c.fillStyle = K.dark; c.fillRect(gx + gw + 18, gy + 190, 60, 8);
  c.fillStyle = '#14181f'; c.fillRect(24, h * 0.84, w - 48, h * 0.1); c.strokeStyle = INK; c.strokeRect(24, h * 0.84, w - 48, h * 0.1); c.lineWidth = 8; c.strokeRect(0, 0, w, h);
}

/** the wall above the bench: labelled bins on two shelves, a pegboard of hung tools with shadow-board outlines, and a whiteboard */
export function toolWall(c: C, w: number, h: number) {
  const r = rng(31), lw = 4, sh: V2 = [7, 5], E: V2 = [-9, -6];
  const pw = (x: number, y: number, a: number, parts: Part[], l: number, s: V2, ext: V2 | null = E) => put(c, x, y, a, parts, l, s, 1, ext, 0.8);
  c.fillStyle = '#8791a6'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(30,36,56,.3)'; for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) c.fillRect(x, y, 4, 4);
  // left: two shelves of bins
  const SX = 40, SW = w * 0.33;
  for (let row = 0; row < 2; row++) {
    const sy = 340 + row * 300; c.fillStyle = K.dark; c.fillRect(SX - 12, sy, SW + 24, 22); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(SX - 12, sy, SW + 24, 22);
    let x = SX + 8; while (x < SX + SW - 70) { const bw = 70 + r() * 50, bh = 90 + r() * 90, col = [K.blue, K.teal, K.red, K.yel, K.green, K.plum][Math.floor(r() * 6)]; pw(x + bw / 2, sy - bh / 2, 0, bin(bw, bh, col), lw, sh, [-26, -18]); x += bw + 10; }
  }
  pw(SX + 90, 140, 0, [[rr(-80, -50, 160, 100, 6), K.wood], [rr(-80, -50, 160, 28, 4), K.woodD]], lw, sh, [-22, -15]); pw(SX + 260, 150, 0.04, [[rr(-90, -45, 180, 90, 6), K.wood], [rr(-90, -45, 180, 26, 4), K.woodD]], lw, sh, [-22, -15]);
  // middle: tools on the pegboard, with outlines where one is missing
  const PX = w * 0.38, PW = w * 0.34;
  const hung: { y: number; items: (() => Part[])[] }[] = [
    { y: 110, items: [() => spanner(230, K.steel), () => spanner(200, K.steelL), () => spanner(170, K.steel), () => spanner(140, K.steelL)] },
    { y: 250, items: [() => hammer(210), () => pliers(170, K.yel), () => pliers(170, K.red), () => driver(190, K.red)] },
    { y: 390, items: [() => drill(200), () => driver(200, K.yel), () => driver(160, K.blue), () => spanner(190, K.steel)] },
  ];
  hung.forEach((row, ri) => row.items.forEach((mk, i) => {
    const x = PX + 30 + i * (PW / 4), y = row.y + (ri % 2) * 8;
    if (ri === 1 && i === 3) { c.save(); c.translate(x + 80, y + 60); c.rotate(1.57); c.setLineDash([12, 9]); c.strokeStyle = '#cfd6e4'; c.lineWidth = 4; for (const [p] of driver(190)) { p(c); c.stroke(); } c.restore(); return; }
    pw(x + 60, y + 70, 1.57, mk(), lw, sh); c.fillStyle = K.yel; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(x + 60, y - 12, 9, 0, 7); c.fill(); c.stroke();
  }));
  pw(PX + PW - 150, 560, 0, coil(60), lw, sh, [-14, -10]); pw(PX + 120, 580, 0, coil(46), lw, sh, [-14, -10]); pw(PX + 260, 590, 0.2, paper(120, 160), lw, sh, [-3, -2]); pw(PX + PW - 40, 590, 0, can(34, K.orange), lw, sh, [-14, -10]);
  // right: whiteboard with a scribbled car, notes, a clipboard and a clock
  const WX = w * 0.75, WY = 60, WW = w * 0.22, WH = 400;
  c.fillStyle = K.steelL; c.fillRect(WX - 10, WY - 10, WW + 20, WH + 20); c.strokeStyle = INK; c.lineWidth = lw + 2; c.strokeRect(WX - 10, WY - 10, WW + 20, WH + 20);
  c.fillStyle = '#f7f3e8'; c.fillRect(WX, WY, WW, WH);
  c.strokeStyle = '#2f6fe0'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(WX + 40, WY + 200); c.quadraticCurveTo(WX + 100, WY + 140, WX + 190, WY + 160); c.quadraticCurveTo(WX + 250, WY + 170, WX + WW - 40, WY + 210); c.lineTo(WX + 40, WY + 210); c.stroke();
  c.beginPath(); c.arc(WX + 100, WY + 225, 22, 0, 7); c.arc(WX + WW - 100, WY + 225, 22, 0, 7); c.stroke();
  c.strokeStyle = '#c8402f'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(WX + 40, WY + 290 + i * 26); c.lineTo(WX + 40 + 120 + r() * (WW - 200), WY + 290 + i * 26); c.stroke(); }
  c.strokeStyle = '#2a2d38'; c.lineWidth = 5; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(WX + 40, WY + 50 + i * 28); c.lineTo(WX + 80 + r() * (WW - 160), WY + 50 + i * 28); c.stroke(); }
  pw(WX + WW - 30, WY + 40, 0.1, [[rr(-26, -22, 52, 44, 2), K.yel]], lw, sh, [-3, -2]); pw(WX + 30, WY + WH - 30, -0.08, [[circ(0, 0, 14), K.red]], 3, sh, [-5, -4]);
  pw(WX + 90, WY + WH + 110, 0.05, [[rr(-70, -90, 140, 180, 6), K.wood], [rr(-58, -72, 116, 150, 2), K.cream], [rr(-26, -96, 52, 20, 4), K.steelD]], lw, sh, [-8, -6]);
  pw(WX + WW - 90, WY + WH + 110, 0, [[circ(0, 0, 80), K.cream], [circ(0, 0, 68), '#fffaf0'], [rr(-4, -52, 8, 52, 3), K.dark], [rr(-3, -4, 38, 8, 3), K.dark]], lw, sh, [-14, -10]);
  c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(0, 0, w, h);
}

/** a box seen from the front-left above: a front face with a lit left strip and shaded right strip, a lit top and a left side */
const body = (c: C, x: number, y: number, w: number, h: number, col: string, lw: number) => {
  const d = Math.min(w, h) * 0.14, dx = d * 0.95, dy = d * 0.7;
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = lw;
  c.fillStyle = mul(col, 0.8); c.beginPath(); c.moveTo(x, y); c.lineTo(x - dx, y - dy); c.lineTo(x - dx, y + h - dy); c.lineTo(x, y + h); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = mul(col, 1.2); c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w - dx, y - dy); c.lineTo(x - dx, y - dy); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = col; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 3, y + 3, w * 0.13, h - 6); c.fillStyle = 'rgba(20,18,40,.3)'; c.fillRect(x + w * 0.8, y + 3, w * 0.2 - 3, h - 6); c.strokeRect(x, y, w, h);
};

/** a rolling tool cart seen from the front: drawers, tools laid on top, wheels (flat cut-out, alpha outside) */
export function cartCutout(c: C, w: number, h: number) {
  c.save(); c.translate(w * 0.09, h * 0.07); c.scale(0.86, 0.9);
  const lw = 7, sh: V2 = [8, 0];
  for (const x of [w * 0.16, w * 0.84]) put(c, x, h - 26, 0, [[circ(0, 0, 22), K.dark], [circ(0, 0, 9), K.steel]], lw, [0, 0]);
  body(c, w * 0.06, h * 0.3, w * 0.88, h * 0.62, K.red, lw);
  for (let i = 0; i < 3; i++) { const y = h * 0.36 + i * h * 0.16; c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(w * 0.1, y, w * 0.8, h * 0.13); c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(w * 0.1, y, w * 0.8, h * 0.13); put(c, w * 0.5, y + h * 0.065, 0, [[rr(-34, -7, 68, 14, 7), K.steelL]], 4, [0, 0]); }
  body(c, w * 0.02, h * 0.24, w * 0.96, h * 0.07, K.steel, lw);
  put(c, w * 0.3, h * 0.19, 0, spanner(110, K.steelL), 5, sh, 1, [0, 7]); put(c, w * 0.58, h * 0.2, 0, [[rr(-34, -20, 68, 40, 5), K.dark], [rr(-28, -14, 56, 28, 3), '#2a6e86']], 5, sh, 1, [0, 6]); put(c, w * 0.8, h * 0.17, 0, can(18, K.yel), 5, sh, 1, [0, 14]);
  c.strokeStyle = INK; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.1, h * 0.24); c.lineTo(w * 0.1, h * 0.06); c.lineTo(w * 0.9, h * 0.06); c.lineTo(w * 0.9, h * 0.24); c.stroke();
  c.restore();
}

/** a stack of wooden crates with parts spilling out and a cable coil on top */
export function cratesCutout(c: C, w: number, h: number) {
  c.save(); c.translate(w * 0.1, h * 0.09); c.scale(0.84, 0.88);
  const lw = 7, sh: V2 = [9, 0];
  const crate = (x: number, y: number, cw: number, ch: number, col: string) => {
    body(c, x, y, cw, ch, col, lw); c.strokeStyle = 'rgba(60,34,12,.7)'; c.lineWidth = 4; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + 4, y + (ch * i) / 4); c.lineTo(x + cw - 4, y + (ch * i) / 4); c.stroke(); }
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cw, y + ch); c.moveTo(x + cw, y); c.lineTo(x, y + ch); c.stroke();
  };
  crate(w * 0.04, h * 0.5, w * 0.58, h * 0.48, K.wood); crate(w * 0.66, h * 0.62, w * 0.3, h * 0.36, K.woodD); crate(w * 0.12, h * 0.16, w * 0.44, h * 0.34, K.wood);
  put(c, w * 0.78, h * 0.55, 0, coil(30), 5, sh, 1, [0, 12]); put(c, w * 0.34, h * 0.11, 0.2, engPart(22), 5, sh, 1, [0, 18]);
  put(c, w * 0.84, h * 0.6, 0, [[rr(-34, -10, 68, 20, 4), K.blue], [rr(-22, -6, 44, 12, 2), K.cream]], 4, sh, 1, [0, 8]);
  c.restore();
}

/** the strategy wall in the office: a season calendar (twelve rounds), a ladder of bars, sticky notes and empty sponsor slots. Decoration only: it holds no game data. */
export function strategyBoard(c: C, w: number, h: number) {
  const r = rng(41), ink = (lw = 5) => { c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; };
  c.fillStyle = '#efe9d8'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(120,100,60,.06)'; for (let i = 0; i < 260; i++) c.fillRect(r() * w, r() * h, 30 + r() * 70, 2);
  c.fillStyle = K.dark; c.font = '800 34px sans-serif'; c.textBaseline = 'middle'; c.fillText('SEASON PLAN', 36, 46); c.fillRect(36, 74, 250, 6);
  // calendar: 4 x 3 round cells, the first one marked as the next race, a route line through them
  const cw = 108, ch = 92, x0 = 36, y0 = 108; const cells: V2[] = [];
  for (let i = 0; i < 12; i++) { const x = x0 + (i % 4) * (cw + 14), y = y0 + Math.floor(i / 4) * (ch + 14); cells.push([x + cw / 2, y + ch / 2]); c.fillStyle = i === 0 ? K.yel : '#fbf6e8'; ink(5); c.beginPath(); c.roundRect(x, y, cw, ch, 8); c.fill(); c.stroke(); c.fillStyle = K.dark; c.font = '800 38px sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), x + cw / 2, y + 34); c.fillStyle = [K.teal, K.blue, K.red, K.green][i % 4]; c.fillRect(x + 14, y + ch - 28, cw - 28, 10); }
  c.textAlign = 'left'; ink(4); c.setLineDash([12, 10]); c.strokeStyle = K.red; c.beginPath(); cells.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.setLineDash([]);
  for (const [x, y] of cells.slice(0, 4)) { c.fillStyle = K.red; ink(3); c.beginPath(); c.arc(x + 30, y + 18, 9, 0, 7); c.fill(); c.stroke(); }
  // ladder of standing bars (the team highlighted)
  const lx = 560, ly = 104; c.fillStyle = K.dark; c.font = '800 28px sans-serif'; c.fillText('LADDER', lx, 60); c.fillRect(lx, 74, 150, 5);
  for (let i = 0; i < 10; i++) { const bw = 330 - i * 24 - r() * 16, y = ly + i * 38; c.fillStyle = i === 6 ? K.yel : i < 3 ? K.teal : '#c9cfdb'; ink(4); c.beginPath(); c.roundRect(lx, y, bw, 28, 5); c.fill(); c.stroke(); c.fillStyle = K.dark; c.font = '700 20px sans-serif'; c.fillText(String(i + 1), lx + 10, y + 15); }
  // sticky notes with scribbles
  const note = (x: number, y: number, col: string, rot: number) => { c.save(); c.translate(x, y); c.rotate(rot); c.shadowColor = SHADOW; c.shadowBlur = 8; c.shadowOffsetX = 5; c.shadowOffsetY = 6; c.fillStyle = col; c.fillRect(0, 0, 112, 100); c.shadowColor = 'transparent'; ink(4); c.strokeRect(0, 0, 112, 100); c.fillStyle = 'rgba(40,40,60,.7)'; for (let k = 0; k < 4; k++) c.fillRect(14, 24 + k * 18, 40 + r() * 46, 5); c.restore(); };
  note(905, 96, '#ffe27a', -0.05); note(905, 214, '#9fe3d8', 0.04); note(905, 332, '#ffb3a1', -0.03);
  // sponsor slots: empty dashed frames waiting for a logo
  c.fillStyle = K.dark; c.font = '800 24px sans-serif'; c.fillText('SPONSORS', 36, 438); ink(4); c.setLineDash([14, 9]);
  for (let i = 0; i < 4; i++) { c.strokeStyle = '#5b6578'; c.beginPath(); c.roundRect(36 + i * 142, 462, 126, 74, 8); c.stroke(); c.fillStyle = '#9aa3b5'; c.font = '800 34px sans-serif'; c.textAlign = 'center'; c.fillText('?', 36 + i * 142 + 63, 500); c.textAlign = 'left'; }
  c.setLineDash([]); c.strokeStyle = INK; c.lineWidth = 12; c.strokeRect(0, 0, w, h);
}

/** the blueprint wall in the lab: a navy sheet with a grid, a side and a top view of a hover car, dimension lines and a title block. Decoration only (the figures are not game data). */
export function blueprintBoard(c: C, w: number, h: number) {
  c.fillStyle = '#16335f'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(160,210,255,.16)'; c.lineWidth = 2; for (let x = 0; x < w; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const ln = (lw = 4, col = '#bfe6ff') => { c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; };
  // side view (nose to the right): hull, cockpit, rear wing, two emitter pods
  ln(5); c.beginPath(); c.moveTo(60, 250); c.lineTo(110, 200); c.lineTo(300, 190); c.lineTo(420, 170); c.lineTo(640, 215); c.lineTo(690, 250); c.lineTo(640, 275); c.lineTo(120, 280); c.closePath(); c.stroke();
  c.beginPath(); c.moveTo(380, 172); c.quadraticCurveTo(450, 120, 540, 200); c.stroke(); c.beginPath(); c.moveTo(70, 200); c.lineTo(70, 130); c.lineTo(150, 130); c.stroke();
  for (const x of [190, 520]) { c.beginPath(); c.ellipse(x, 300, 52, 16, 0, 0, 7); c.stroke(); }
  // top view: symmetrical body, nose up, with the wing and pods out wide
  const cx = 840, cy = 250; ln(5); c.beginPath(); c.moveTo(cx, cy - 190); c.quadraticCurveTo(cx + 46, cy - 60, cx + 40, cy + 120); c.lineTo(cx - 40, cy + 120); c.quadraticCurveTo(cx - 46, cy - 60, cx, cy - 190); c.stroke();
  for (const s of [-1, 1]) { c.beginPath(); c.roundRect(cx + s * 104 - 28, cy - 30, 56, 170, 18); c.stroke(); c.beginPath(); c.moveTo(cx + s * 40, cy + 20); c.lineTo(cx + s * 76, cy + 20); c.stroke(); }
  c.strokeRect(cx - 110, cy + 128, 220, 28);
  // dimension lines with ticks and small figures
  ln(2.5, '#7fc4ff'); c.fillStyle = '#9fd6ff'; c.font = '600 22px monospace'; c.textAlign = 'center';
  const dim = (x0: number, y0: number, x1: number, y1: number, label: string) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); for (const [x, y] of [[x0, y0], [x1, y1]]) { c.beginPath(); c.moveTo(x - (y1 === y0 ? 0 : 10), y - (x1 === x0 ? 0 : 10)); c.lineTo(x + (y1 === y0 ? 0 : 10), y + (x1 === x0 ? 0 : 10)); c.stroke(); } c.fillText(label, (x0 + x1) / 2, (y0 + y1) / 2 - 10); };
  dim(60, 345, 690, 345, '4.60'); dim(20, 130, 20, 280, '1.10'); dim(cx - 144, 470, cx + 144, 470, '2.20');
  // title block and a small table
  c.strokeStyle = '#bfe6ff'; c.lineWidth = 4; c.strokeRect(560, 395, 440, 150); c.beginPath(); c.moveTo(560, 450); c.lineTo(1000, 450); c.moveTo(790, 395); c.lineTo(790, 545); c.stroke(); c.textAlign = 'left'; c.fillStyle = '#e8f6ff'; c.font = '700 26px monospace'; c.fillText('CHASSIS STUDY', 575, 424); c.font = '600 20px monospace'; c.fillStyle = '#9fd6ff'; c.fillText('REV C', 575, 480); c.fillText('SHEET 2/9', 575, 520); c.fillText('SCALE 1:20', 805, 480); c.fillText('R&D', 805, 520);
  const r = rng(77); c.strokeStyle = 'rgba(191,230,255,.7)'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { const y = 395 + i * 25; c.beginPath(); c.moveTo(40, y + 20); c.lineTo(40 + 60 + r() * 360, y + 20); c.stroke(); }
  c.strokeStyle = INK; c.lineWidth = 12; c.strokeRect(0, 0, w, h);
}
