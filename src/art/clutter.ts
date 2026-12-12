import { INK } from './tokens.ts';
import { rng } from './kit.ts';

/**
 * Painted clutter for the diorama: tools, parts, bins and papers drawn into textures with the same ink as the 3D objects, with soft contact shadows baked in the key light's direction (right and back).
 * The camera never moves, so detail painted in the right perspective reads as objects while costing one draw call per surface. Everything is drawn by code (no raster art).
 */
type C = CanvasRenderingContext2D;
type Part = [(c: C) => void, string];
const K = { steel: '#aab4c4', steelD: '#59647a', steelL: '#d3dae6', red: '#c8402f', yel: '#f2a900', blue: '#2f6fe0', teal: '#14c4b8', cream: '#f1e4c4', dark: '#2a2d38', wood: '#a8743f', woodD: '#7b522b', plum: '#6a3fa0', green: '#4e9a5a', orange: '#e8742a' };
const SHADOW = 'rgba(14,16,38,.34)';

const rr = (x: number, y: number, w: number, h: number, r = Math.min(w, h) * 0.3) => (c: C) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const circ = (x: number, y: number, r: number) => (c: C) => { c.beginPath(); c.arc(x, y, r, 0, 7); };
const hex = (x: number, y: number, r: number) => (c: C) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); };

/** draws one object: a soft shadow copy first, then the inked parts */
function put(c: C, x: number, y: number, a: number, parts: Part[], lw: number, sh: [number, number], z = 1) {
  c.save(); c.translate(x + sh[0], y + sh[1]); c.rotate(a); c.scale(z, z); c.fillStyle = SHADOW; for (const [p] of parts) { p(c); c.fill(); } c.restore();
  c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z); c.lineJoin = 'round'; c.lineWidth = lw / z; c.strokeStyle = INK;
  for (const [p, f] of parts) { p(c); c.fillStyle = f; c.fill(); c.stroke(); } c.restore();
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
const mug = (r: number, col: string): Part[] => [[circ(r * 1.1, 0, r * 0.35), col], [circ(0, 0, r), col], [circ(0, 0, r * 0.65), '#3a2a22']];
const coil = (r: number): Part[] => [[circ(0, 0, r), K.dark], [circ(0, 0, r * 0.62), '#4a4f5e'], [circ(0, 0, r * 0.3), K.wood]];
const bolt = (r: number): Part[] => [[hex(0, 0, r), K.steelD], [circ(0, 0, r * 0.4), K.steel]];
const engPart = (r: number): Part[] => [[rr(-r * 1.5, -r * 0.8, r * 3, r * 1.6, r * 0.4), K.steel], [rr(-r * 0.9, -r * 1.0, r * 0.35, r * 2, 3), K.steelD], [rr(r * 0.4, -r * 1.0, r * 0.35, r * 2, 3), K.steelD], [circ(r * 1.1, 0, r * 0.35), K.orange]];
const rag = (r: number): Part[] => [[(c: C) => { c.beginPath(); c.ellipse(0, 0, r, r * 0.65, 0.4, 0, 7); }, K.red]];

/** the bench top: wood, stains, and a dense spread of tools and parts that never overlap each other */
export function benchTexture(c: C, w: number, h: number) {
  const r = rng(77), lw = 5, Z = 1.75, sh: [number, number] = [12, -8];
  c.fillStyle = K.wood; c.fillRect(0, 0, w, h);
  for (let y = h / 4; y < h; y += h / 4) { c.strokeStyle = 'rgba(60,34,12,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  for (let i = 0; i < 160; i++) { c.strokeStyle = `rgba(${r() < 0.5 ? '70,40,14' : '255,220,170'},${0.06 + r() * 0.1})`; c.lineWidth = 1 + r() * 2; const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + r() * 180, y + (r() - 0.5) * 6); c.stroke(); }
  for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(40,24,12,.22)'; c.beginPath(); c.ellipse(r() * w, r() * h, 28 + r() * 40, 14 + r() * 18, r(), 0, 7); c.fill(); }
  const reserved = [[0.08, 0.2], [0.82, 0.9]];
  const placed: { x: number; y: number; r: number }[] = [];
  const kinds: { r: number; mk: () => Part[] }[] = [];
  const add = (n: number, rad: number, mk: () => Part[]) => { for (let i = 0; i < n; i++) kinds.push({ r: rad, mk }); };
  add(3, 96, () => spanner(190, r() < 0.5 ? K.steel : K.steelL)); add(2, 80, () => driver(150, r() < 0.5 ? K.red : K.yel)); add(1, 80, () => hammer(170)); add(2, 70, () => pliers(140, r() < 0.5 ? K.yel : K.red));
  add(1, 85, () => drill(170)); add(2, 55, () => bin(90, 70, r() < 0.5 ? K.blue : K.teal)); add(3, 34, () => can(30, r() < 0.5 ? K.red : K.blue)); add(2, 60, () => paper(110, 80)); add(1, 70, () => tablet(140, 100));
  add(1, 38, () => mug(30, K.cream)); add(2, 42, () => coil(40)); add(8, 22, () => bolt(14 + r() * 8)); add(2, 62, () => engPart(30)); add(1, 55, () => rag(48)); add(2, 55, () => bin(70, 54, K.plum));
  for (const k of kinds) for (let tries = 0; tries < 60; tries++) {
    const R = k.r * Z, x = R + r() * (w - 2 * R), y = Math.min(h - 40, R * 0.55 + 12 + r() * Math.max(1, h - R * 1.1 - 40)), u = x / w;
    if (reserved.some(([a, b]) => u > a - 0.03 && u < b + 0.03)) continue;
    if (placed.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.6) < (p.r + R) * 0.6)) continue;
    placed.push({ x, y, r: R }); put(c, x, y, r() * 6.28, k.mk(), lw, sh, Z); break;
  }
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, h - 16, w, 16); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(0, 0, w, h);
}

/** the wall above the bench: labelled bins on two shelves, a pegboard of hung tools with shadow-board outlines, and a whiteboard */
export function toolWall(c: C, w: number, h: number) {
  const r = rng(31), lw = 4, sh: [number, number] = [7, 5];
  c.fillStyle = '#8791a6'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(30,36,56,.3)'; for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) c.fillRect(x, y, 4, 4);
  // left: two shelves of bins
  const SX = 40, SW = w * 0.33;
  for (let row = 0; row < 2; row++) {
    const sy = 340 + row * 300; c.fillStyle = K.dark; c.fillRect(SX - 12, sy, SW + 24, 22); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(SX - 12, sy, SW + 24, 22);
    let x = SX + 8; while (x < SX + SW - 70) { const bw = 70 + r() * 50, bh = 90 + r() * 90, col = [K.blue, K.teal, K.red, K.yel, K.green, K.plum][Math.floor(r() * 6)]; put(c, x + bw / 2, sy - bh / 2, 0, bin(bw, bh, col), lw, sh); x += bw + 10; }
  }
  put(c, SX + 90, 140, 0, [[rr(-80, -50, 160, 100, 6), K.wood], [rr(-80, -50, 160, 28, 4), K.woodD]], lw, sh); put(c, SX + 260, 150, 0.04, [[rr(-90, -45, 180, 90, 6), K.wood], [rr(-90, -45, 180, 26, 4), K.woodD]], lw, sh);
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
    put(c, x + 60, y + 70, 1.57, mk(), lw, sh); c.fillStyle = K.yel; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(x + 60, y - 12, 9, 0, 7); c.fill(); c.stroke();
  }));
  put(c, PX + PW - 150, 560, 0, coil(60), lw, sh); put(c, PX + 120, 580, 0, coil(46), lw, sh); put(c, PX + 260, 590, 0.2, paper(120, 160), lw, sh); put(c, PX + PW - 40, 590, 0, can(34, K.orange), lw, sh);
  // right: whiteboard with a scribbled car, notes, a clipboard and a clock
  const WX = w * 0.75, WY = 60, WW = w * 0.22, WH = 400;
  c.fillStyle = K.steelL; c.fillRect(WX - 10, WY - 10, WW + 20, WH + 20); c.strokeStyle = INK; c.lineWidth = lw + 2; c.strokeRect(WX - 10, WY - 10, WW + 20, WH + 20);
  c.fillStyle = '#f7f3e8'; c.fillRect(WX, WY, WW, WH);
  c.strokeStyle = '#2f6fe0'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(WX + 40, WY + 200); c.quadraticCurveTo(WX + 100, WY + 140, WX + 190, WY + 160); c.quadraticCurveTo(WX + 250, WY + 170, WX + WW - 40, WY + 210); c.lineTo(WX + 40, WY + 210); c.stroke();
  c.beginPath(); c.arc(WX + 100, WY + 225, 22, 0, 7); c.arc(WX + WW - 100, WY + 225, 22, 0, 7); c.stroke();
  c.strokeStyle = '#c8402f'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(WX + 40, WY + 290 + i * 26); c.lineTo(WX + 40 + 120 + r() * (WW - 200), WY + 290 + i * 26); c.stroke(); }
  c.strokeStyle = '#2a2d38'; c.lineWidth = 5; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(WX + 40, WY + 50 + i * 28); c.lineTo(WX + 80 + r() * (WW - 160), WY + 50 + i * 28); c.stroke(); }
  put(c, WX + WW - 30, WY + 40, 0.1, [[rr(-26, -22, 52, 44, 2), K.yel]], lw, sh); put(c, WX + 30, WY + WH - 30, -0.08, [[circ(0, 0, 14), K.red]], 3, sh);
  put(c, WX + 90, WY + WH + 110, 0.05, [[rr(-70, -90, 140, 180, 6), K.wood], [rr(-58, -72, 116, 150, 2), K.cream], [rr(-26, -96, 52, 20, 4), K.steelD]], lw, sh);
  put(c, WX + WW - 90, WY + WH + 110, 0, [[circ(0, 0, 80), K.cream], [circ(0, 0, 68), '#fffaf0'], [rr(-4, -52, 8, 52, 3), K.dark], [rr(-3, -4, 38, 8, 3), K.dark]], lw, sh);
  c.strokeStyle = INK; c.lineWidth = 10; c.strokeRect(0, 0, w, h);
}

const body = (c: C, x: number, y: number, w: number, h: number, col: string, lw: number) => {
  c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x + 4, y + 4, w * 0.14, h - 8); c.fillStyle = 'rgba(20,18,40,.28)'; c.fillRect(x + w * 0.8, y + 4, w * 0.2 - 4, h - 8);
  c.strokeStyle = INK; c.lineWidth = lw; c.beginPath(); c.roundRect(x, y, w, h, 8); c.stroke();
};

/** a rolling tool cart seen from the front: drawers, tools laid on top, wheels (flat cut-out, alpha outside) */
export function cartCutout(c: C, w: number, h: number) {
  const lw = 7, sh: [number, number] = [8, 0];
  for (const x of [w * 0.16, w * 0.84]) { put(c, x, h - 26, 0, [[circ(0, 0, 22), K.dark], [circ(0, 0, 9), K.steel]], lw, [0, 0]); }
  body(c, w * 0.06, h * 0.3, w * 0.88, h * 0.62, K.red, lw);
  for (let i = 0; i < 3; i++) { const y = h * 0.36 + i * h * 0.16; c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(w * 0.1, y, w * 0.8, h * 0.13); c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(w * 0.1, y, w * 0.8, h * 0.13); put(c, w * 0.5, y + h * 0.065, 0, [[rr(-34, -7, 68, 14, 7), K.steelL]], 4, [0, 0]); }
  body(c, w * 0.02, h * 0.24, w * 0.96, h * 0.08, K.steel, lw);
  put(c, w * 0.3, h * 0.19, 0, spanner(110, K.steelL), 5, sh); put(c, w * 0.58, h * 0.2, 0, [[rr(-34, -20, 68, 40, 5), K.dark], [rr(-28, -14, 56, 28, 3), '#2a6e86']], 5, sh); put(c, w * 0.8, h * 0.17, 0, can(18, K.yel).map(([p, f]) => [p, f] as Part), 5, sh);
  c.strokeStyle = INK; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.1, h * 0.28); c.lineTo(w * 0.1, h * 0.08); c.lineTo(w * 0.9, h * 0.08); c.lineTo(w * 0.9, h * 0.28); c.stroke();
}

/** a stack of wooden crates with parts spilling out and a cable coil on top */
export function cratesCutout(c: C, w: number, h: number) {
  const lw = 7, sh: [number, number] = [9, 0];
  const crate = (x: number, y: number, cw: number, ch: number, col: string) => {
    body(c, x, y, cw, ch, col, lw); c.strokeStyle = 'rgba(60,34,12,.7)'; c.lineWidth = 4; for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + 4, y + (ch * i) / 4); c.lineTo(x + cw - 4, y + (ch * i) / 4); c.stroke(); }
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cw, y + ch); c.moveTo(x + cw, y); c.lineTo(x, y + ch); c.stroke();
  };
  crate(w * 0.04, h * 0.5, w * 0.58, h * 0.48, K.wood); crate(w * 0.64, h * 0.62, w * 0.32, h * 0.36, K.woodD); crate(w * 0.1, h * 0.14, w * 0.46, h * 0.36, K.wood);
  put(c, w * 0.72, h * 0.54, 0, coil(30), 5, sh); put(c, w * 0.34, h * 0.1, 0.2, engPart(22), 5, sh);
  put(c, w * 0.84, h * 0.58, 0, [[rr(-36, -10, 72, 20, 4), K.blue], [rr(-24, -6, 48, 12, 2), K.cream]], 4, sh);
}
