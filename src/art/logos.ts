/**
 * The sponsors' logos: a mark and a wordmark each, drawn in code so the car, the sponsor window and anything else show the same identity.
 * A badge is a plate in the company's colour, the mark on the left and the name beside it (the second word smaller beneath the first).
 */
import { COMPANIES, type CompanyId } from '../world/sponsors.ts';

type C = CanvasRenderingContext2D;
/** draws in a box of -1..1 about the middle; `a` is the accent colour, `bg` the plate (for cut-outs) */
type Mark = (c: C, a: string, bg: string) => void;
export interface Logo { bg: string; accent: string; fg: string; mark: Mark }

const path = (c: C, pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) (i ? c.lineTo(pts[i], pts[i + 1]) : c.moveTo(pts[i], pts[i + 1])); c.closePath(); };
const fill = (c: C, col: string, pts: number[]) => { c.fillStyle = col; path(c, pts); c.fill(); };
const dot = (c: C, col: string, x: number, y: number, r: number) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const line = (c: C, col: string, w: number, draw: () => void) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); draw(); c.stroke(); };
const star = (n: number, outer: number, inner: number, turn = 0) => Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? inner : outer, a = turn + (i * Math.PI) / n - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; }).flat();

export const LOGOS: Record<CompanyId, Logo> = {
  // the parts makers
  okabe: { bg: '#e9eef3', accent: '#b3362b', fg: '#14121f', mark: (c, a, bg) => { dot(c, a, 0, 0, 0.9); dot(c, bg, 0, 0, 0.52); fill(c, a, [-0.9, -0.14, 0.9, -0.14, 0.9, 0.14, -0.9, 0.14]); } },
  brannoch: { bg: '#3a2a20', accent: '#b5713f', fg: '#f1e3d0', mark: (c, a, bg) => { fill(c, a, star(3, 0.95, 0.95 * 0.866)); dot(c, bg, 0, 0, 0.4); line(c, bg, 0.13, () => { c.moveTo(0.3, -0.3); c.lineTo(0.7, -0.7); }); } },
  halberd: { bg: '#17181d', accent: '#ffb21e', fg: '#ffb21e', mark: (c, a) => { line(c, a, 0.2, () => { c.moveTo(-0.1, -0.9); c.lineTo(-0.1, 0.9); }); fill(c, a, [0, -0.7, 0.75, -0.85, 0.95, -0.25, 0.75, 0.3, 0, 0.1]); fill(c, a, [-0.2, -0.5, -0.8, -0.28, -0.2, -0.08]); } },
  aurelle: { bg: '#f3eee2', accent: '#b8973f', fg: '#2a2418', mark: (c, a) => { fill(c, a, star(4, 1, 0.2)); fill(c, a, star(4, 0.45, 0.14, Math.PI / 4)); } },
  voltaic: { bg: '#24123d', accent: '#b06bff', fg: '#f4ecff', mark: (c, a) => fill(c, a, [0.25, -1, -0.65, 0.12, -0.05, 0.12, -0.3, 1, 0.68, -0.22, 0.05, -0.22]) },
  strake: { bg: '#0f2b2c', accent: '#19d3c5', fg: '#e6fffb', mark: (c, a) => { for (let i = 0; i < 3; i++) { const x = -0.8 + i * 0.55; fill(c, a, [x + 0.42, -0.8 + i * 0.16, x + 0.68, -0.8 + i * 0.16, x + 0.18, 0.8, x - 0.08, 0.8]); } } },
  vesper: { bg: '#8e1f27', accent: '#ffd9a0', fg: '#fff3e8', mark: (c, a) => { fill(c, a, star(4, 0.6, 0.14).map((v, i) => (i % 2 ? v - 0.32 : v))); line(c, a, 0.16, () => c.arc(0, 1.35, 1.15, Math.PI * 1.22, Math.PI * 1.78)); } },
  ferrow: { bg: '#10210c', accent: '#8fdc3c', fg: '#f0ffe4', mark: (c, a) => { line(c, a, 0.24, () => { c.moveTo(0, 0.88); c.lineTo(0, 0.1); c.lineTo(-0.62, -0.62); c.moveTo(0, 0.1); c.lineTo(0.62, -0.62); }); fill(c, a, [-0.92, -0.92, -0.32, -0.82, -0.82, -0.32]); fill(c, a, [0.92, -0.92, 0.32, -0.82, 0.82, -0.32]); } },
  // the brands
  ferro: { bg: '#2f6fe0', accent: '#ffc23d', fg: '#fff3d6', mark: (c, a) => { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { c.fillStyle = x === y ? a : '#fff3d6'; c.fillRect(x * 0.62 - 0.22, y * 0.62 - 0.22, 0.44, 0.44); } } },
  skyline: { bg: '#cfe8f7', accent: '#2f6fe0', fg: '#12243a', mark: (c, a) => { fill(c, a, [-1, 0.25, 1, -0.75, 0.15, 0.2, -0.2, 0.75, -0.3, 0.2]); line(c, a, 0.13, () => { c.moveTo(-0.85, 0.72); c.lineTo(0.75, 0.72); }); } },
  prism: { bg: '#4b2a78', accent: '#14c4b8', fg: '#fff3d6', mark: (c, a) => { fill(c, '#fff3d6', [-0.2, -0.85, 0.55, 0.75, -0.95, 0.75]); ['#ff6b3d', '#ffc23d', a].forEach((col, i) => line(c, col, 0.15, () => { c.moveTo(0.15, -0.05); c.lineTo(0.95, -0.35 + i * 0.36); })); } },
  nightingale: { bg: '#1c2745', accent: '#e9c46a', fg: '#f4efe0', mark: (c, a, bg) => { fill(c, a, [-0.82, -0.85, 0.82, -0.85, 0.82, 0.1, 0, 0.98, -0.82, 0.1]); fill(c, bg, [-0.55, 0.18, -0.12, -0.12, 0.08, -0.55, 0.36, -0.5, 0.6, -0.36, 0.34, -0.26, 0.24, 0.12, -0.14, 0.3]); } },
  riot: { bg: '#e0245e', accent: '#ffe14a', fg: '#fff6e6', mark: (c, a, bg) => { fill(c, a, star(9, 1, 0.62)); dot(c, bg, 0.06, 0.08, 0.3); dot(c, '#fff6e6', -0.04, -0.04, 0.1); } },
  bramble: { bg: '#1f4a35', accent: '#c9e4a6', fg: '#f3f6e8', mark: (c, a) => { for (const [x, y] of [[-0.42, -0.12], [0.42, -0.12], [0, 0.55], [0, -0.1], [-0.4, 0.5], [0.4, 0.5]]) dot(c, '#f3f6e8', x, y, 0.27); fill(c, a, [0, -0.42, -0.62, -0.95, -0.08, -0.9, 0, -0.62, 0.08, -0.9, 0.62, -0.95]); } },
  zenko: { bg: '#f6ead2', accent: '#d8432f', fg: '#2b1a14', mark: (c, a) => { c.fillStyle = a; c.beginPath(); c.arc(0, -0.05, 0.92, 0, Math.PI); c.closePath(); c.fill(); fill(c, a, [-0.4, 0.82, 0.4, 0.82, 0.4, 1, -0.4, 1]); line(c, '#2b1a14', 0.11, () => { c.moveTo(-0.55, -0.3); c.lineTo(0.85, -0.95); c.moveTo(-0.3, -0.18); c.lineTo(0.95, -0.66); }); } },
  lumen: { bg: '#101a2b', accent: '#4fe0e6', fg: '#e8fbff', mark: (c, a) => { dot(c, a, -0.55, 0.55, 0.24); for (const r of [0.62, 1.02, 1.42]) line(c, a, 0.19, () => c.arc(-0.55, 0.55, r, -Math.PI / 2, 0)); } },
  harbour: { bg: '#f08a24', accent: '#14233b', fg: '#14233b', mark: (c, a) => { line(c, a, 0.19, () => { c.arc(0, -0.68, 0.2, 0, Math.PI * 2); c.moveTo(0, -0.46); c.lineTo(0, 0.82); c.moveTo(-0.42, -0.2); c.lineTo(0.42, -0.2); }); line(c, a, 0.19, () => c.arc(0, 0.1, 0.74, 0.12 * Math.PI, 0.88 * Math.PI)); for (const s of [-1, 1]) fill(c, a, [s * 0.95, 0.12, s * 0.5, 0.3, s * 0.86, 0.66]); } },
  copperpot: { bg: '#f3e3cd', accent: '#b5653a', fg: '#4a2a1a', mark: (c, a) => { fill(c, a, [-0.72, -0.12, 0.45, -0.12, 0.32, 0.9, -0.59, 0.9]); line(c, a, 0.17, () => c.arc(0.46, 0.3, 0.3, -Math.PI / 2, Math.PI / 2)); for (const x of [-0.42, 0.1]) line(c, a, 0.13, () => { c.moveTo(x, -0.36); c.bezierCurveTo(x - 0.25, -0.56, x + 0.25, -0.7, x, -0.92); }); } },
};

/** the company whose name is painted as `text` (the car's decals hold names in capitals) */
export const companyNamed = (text: string): CompanyId | null => (Object.keys(COMPANIES) as CompanyId[]).find((id) => COMPANIES[id].name.toUpperCase() === text) ?? null;

/** A badge `w` by `h` centred on (x, y). The corners are cut on the slant, like the rest of the sport's signage. */
export function drawLogo(c: C, id: CompanyId, x: number, y: number, w: number, h: number) {
  const l = LOGOS[id], [first, ...rest] = COMPANIES[id].name.toUpperCase().split(' '), second = rest.join(' ');
  c.save(); c.translate(x - w / 2, y - h / 2);
  const cut = h * 0.22;
  fill(c, l.bg, [cut, 0, w, 0, w, h - cut, w - cut, h, 0, h, 0, cut]);
  c.fillStyle = l.accent; c.fillRect(h * 1.02, h * 0.87, w - h * 1.02 - cut, h * 0.055);
  c.save(); c.translate(h * 0.55, h * 0.5); c.scale(h * 0.33, h * 0.33); l.mark(c, l.accent, l.bg); c.restore();
  const left = h * 1.02, room = w - left - h * 0.14;
  c.fillStyle = l.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `italic 700 ${h * (second ? 0.44 : 0.52)}px 'Chakra Petch', 'Arial Narrow', sans-serif`; c.fillText(first, left + room / 2, h * (second ? 0.33 : 0.47), room);
  if (second) { c.font = `600 ${h * 0.24}px 'Chakra Petch', 'Arial Narrow', sans-serif`; c.fillText(second.split('').join('\u2009'), left + room / 2, h * 0.67, room); }
  c.restore();
}
