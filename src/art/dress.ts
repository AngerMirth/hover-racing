import * as THREE from 'three';
import { SKIN, type Fab, type Op, type Zone } from './wardrobe.ts';

/**
 * The clothes painter. The wardrobe (wardrobe.ts) describes clothes as operations on zones (torso, arm, leg, skirt) by height and angle; this file turns that into pixels.
 * A picture's rows follow height up the part and its columns run round it (the middle of the picture faces the front). The skinned body (person.ts) wears the pictures.
 */
export interface PartSpec { zone: Zone; y0: number; y1: number; w: number; h: number; /** the part's radius, for the width of round things like buttons */ rad: number }

// ---------- skin
/**
 * Bare skin with a little drawn anatomy (collarbones, spine, navel, elbows, knees ...) so it does not read as one flat colour. Soft warm shadows and pale highlights only.
 * Nothing is drawn on the chest of a female frame, or anywhere on the groin or seat.
 */
function skinCanvas(spec: PartSpec, skin: string, female: boolean): HTMLCanvasElement {
  const el = document.createElement('canvas'); el.width = spec.w; el.height = spec.h; const c = el.getContext('2d')!;
  if (!skin) return el; // no skin asked for: a clear picture, for laying over a body that has its own
  c.fillStyle = skin; c.fillRect(0, 0, spec.w, spec.h);
  if (spec.zone === 'skirt') return el;
  const SHADE = '95,32,18', LIGHT = '255,240,225';
  const at = (az: number, y: number): [number, number] => [px(spec, az), row(spec, y)];
  /** a soft-edged line through [angle, height] points: three strokes, wide and faint to narrow */
  const line = (pts: number[][], width: number, rgb: string, alpha: number) => {
    c.lineCap = 'round'; c.lineJoin = 'round'; c.filter = 'blur(1.2px)';   // (a browser without canvas filters draws the three strokes alone)
    for (const k of [2.4, 1.5, 0.8]) { c.strokeStyle = `rgba(${rgb},${(alpha * 0.72) / 2.2})`; c.lineWidth = Math.max(0.8, width * k); c.beginPath(); pts.forEach(([a, y], i) => (i ? c.lineTo(...at(a, y)) : c.moveTo(...at(a, y)))); c.stroke(); }
    c.filter = 'none';
  };
  /** a soft round patch, `ha` degrees by `hy` metres half-size */
  const blob = (az: number, y: number, ha: number, hy: number, rgb: string, alpha: number) => {
    const [x, v] = at(az, y), rx = (ha / 360) * spec.w, ry = (hy / (spec.y1 - spec.y0)) * spec.h;
    c.save(); c.translate(x, v); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${alpha * 0.85})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  };
  if (spec.zone === 'torso') {
    blob(0, 0.548, 75, 0.035, SHADE, 0.34);                                              // shadow under the chin
    for (const s of [-1, 1]) {
      line([[s * 34, 0.565], [s * 20, 0.515], [s * 5, 0.472]], 2.2, SHADE, 0.16);        // neck
      line([[s * 7, 0.452], [s * 24, 0.456], [s * 44, 0.47], [s * 60, 0.468]], 2.2, SHADE, 0.34);   // collarbone, shadow under
      line([[s * 9, 0.466], [s * 26, 0.47], [s * 44, 0.482]], 1.8, LIGHT, 0.3);
      blob(s * 92, 0.2, 22, 0.19, SHADE, 0.16);                                          // the side of the ribs and waist
      line([[s * 166, 0.39], [s * 146, 0.37], [s * 138, 0.31], [s * 150, 0.27]], 2.2, SHADE, 0.22);   // shoulder blade
      if (!female) line([[s * 4, 0.292], [s * 22, 0.278], [s * 42, 0.29], [s * 56, 0.33]], 2.4, SHADE, 0.2);
    }
    blob(0, 0.452, 7, 0.014, SHADE, 0.3);                                                // the notch of the throat
    line([[0, female ? 0.19 : 0.25], [0, 0.1]], 1.6, SHADE, female ? 0.08 : 0.14);       // midline of the stomach
    if (!female) { line([[0, 0.3], [0, 0.4]], 1.6, SHADE, 0.12); for (const y of [0.14, 0.19]) for (const s of [-1, 1]) line([[s * 3, y], [s * 17, y + 0.004]], 1.4, SHADE, 0.09); }
    blob(0, 0.072, 4.5, 0.012, SHADE, 0.75); blob(0, 0.084, 6, 0.006, LIGHT, 0.4);       // navel
    for (const a of [-180, 180]) line([[a, 0.05], [a, 0.2], [a, 0.34], [a, 0.45]], 2.8, SHADE, 0.24);   // the spine (the back is split across the picture's two edges)
  } else if (spec.zone === 'arm') {
    blob(0, 0.14, 70, 0.08, LIGHT, 0.16); blob(0, 0.37, 70, 0.07, LIGHT, 0.13);         // upper arm and forearm catch the light
    line([[-42, 0.294], [-12, 0.284], [20, 0.29], [42, 0.3]], 1.1, SHADE, 0.34);         // inside of the elbow
    for (const a of [-180, 180]) blob(a, 0.29, 55, 0.028, SHADE, 0.34);                  // the point of the elbow
    line([[-55, 0.522], [0, 0.526], [55, 0.522]], 0.8, SHADE, 0.3);                      // wrist
    for (const side of [-90, 90]) for (const d of [-24, 0, 24]) line([[side + d, 0.588], [side + d, 0.632]], 0.6, SHADE, 0.34);   // fingers
  } else {
    blob(0, 0.3, 45, 0.11, LIGHT, 0.13);                                                 // lower thigh
    blob(0, 0.428, 34, 0.032, LIGHT, 0.34); line([[-36, 0.452], [-14, 0.472], [14, 0.472], [36, 0.452]], 1.6, SHADE, 0.32); line([[-30, 0.402], [0, 0.39], [30, 0.402]], 1.2, SHADE, 0.14);   // kneecap
    for (const a of [-180, 180]) { line([[a - 40, 0.444], [a, 0.436], [a + 40, 0.444]], 1.3, SHADE, 0.32); blob(a, 0.57, 55, 0.09, LIGHT, 0.14); line([[a, 0.52], [a, 0.62]], 1.4, SHADE, 0.12); }   // back of the knee and calf
    line([[0, 0.5], [2, 0.64], [0, 0.78]], 1.8, LIGHT, 0.22);                            // shin
    for (const side of [-90, 90]) blob(side, 0.848, 34, 0.022, SHADE, 0.36);             // ankle bones
  }
  return el;
}

// ---------- painting
const px = (spec: PartSpec, az: number) => (0.5 + az / 360) * spec.w, row = (spec: PartSpec, y: number) => (1 - (y - spec.y0) / (spec.y1 - spec.y0)) * spec.h;
let fabricShow = 1;
function overlay(c: CanvasRenderingContext2D, fab: Fab | undefined, x: number, y: number, w: number, h: number) {
  if (!fab || w <= 0 || h <= 0) return; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha *= fabricShow;
  if (fab === 'denim') { c.strokeStyle = 'rgba(0,0,0,0.10)'; c.lineWidth = 1; for (let i = -h; i < w; i += 3) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); c.stroke(); } }
  else if (fab === 'knit') { c.fillStyle = 'rgba(0,0,0,0.11)'; for (let i = 0; i < w; i += 3) c.fillRect(x + i, y, 1, h); }
  else if (fab === 'canvas') { c.fillStyle = 'rgba(0,0,0,0.06)'; for (let i = 0; i < w; i += 3) c.fillRect(x + i, y, 1, h); for (let j = 0; j < h; j += 3) c.fillRect(x, y + j, w, 1); }
  else if (fab === 'fleece') { c.fillStyle = 'rgba(255,255,255,0.08)'; for (let j = 0; j < h; j += 4) for (let i = (j / 4) % 2 ? 2 : 0; i < w; i += 4) c.fillRect(x + i, y + j, 1.5, 1.5); }
  else if (fab === 'suit') { c.fillStyle = 'rgba(0,0,0,0.05)'; for (let j = 0; j < h; j += 2) c.fillRect(x, y + j, w, 1); }
  else if (fab === 'leather') { c.fillStyle = 'rgba(255,255,255,0.05)'; for (let j = 0; j < h; j += 7) c.fillRect(x, y + j, w, 2); }
  c.restore();
}
function pattern(c: CanvasRenderingContext2D, pat: string, col: string, sz: number, x: number, y: number, w: number, h: number, spec: PartSpec) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const s = Math.max(3, sz / (spec.y1 - spec.y0) * spec.h); c.fillStyle = col; c.strokeStyle = col;
  if (pat === 'check') { c.globalAlpha = 0.5; for (let i = 0; i * s < spec.w + s; i += 2) c.fillRect(i * s, y, s, h); c.globalAlpha = 0.45; for (let j = 0; y + j * s < y + h + s; j += 2) c.fillRect(x, y + j * s, w, s); }
  else if (pat === 'pin') { c.globalAlpha = 0.4; for (let i = 0; i < spec.w; i += s * 0.9) c.fillRect(i, y, 1, h); }
  else if (pat === 'dots') { c.globalAlpha = 0.55; for (let j = 0; j * s < spec.h + s; j++) for (let i = j % 2 ? s / 2 : 0; i < spec.w; i += s) { c.beginPath(); c.arc(i, y + j * s, s * 0.22, 0, 7); c.fill(); } }
  else if (pat === 'camo') { c.globalAlpha = 0.5; let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let k = 0; k < spec.w * spec.h / 220; k++) { c.beginPath(); c.ellipse(rnd() * spec.w, y + rnd() * h, 4 + rnd() * 9, 3 + rnd() * 6, rnd() * 3, 0, 7); c.fill(); } }
  c.restore();
}
/** paint the operations of a zone onto a fresh canvas texture */
export function paintTexture(spec: PartSpec, ops: Op[], skin: string, female = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(paintCanvas(spec, ops, skin, female)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** `scale` paints the same picture that many times finer (for the new bodies); `weave` sets how strongly the cloth's texture shows */
export function paintCanvas(spec: PartSpec, ops: Op[], skin: string, female = false, scale = 1, weave = 1): HTMLCanvasElement {
  const el = document.createElement('canvas'); el.width = spec.w * scale; el.height = spec.h * scale; const c = el.getContext('2d', { willReadFrequently: true })!; c.scale(scale, scale);
  // the skin itself has some modelling painted on it; anything cut back to skin (necklines, rips, cut-outs) is filled from the same picture so it keeps it
  const bareSkin = skinCanvas(spec, skin, female), skinFill = c.createPattern(bareSkin, 'no-repeat') ?? skin;
  const colour = (s: string) => (s === SKIN ? (skin ? skinFill : '#000') : s);
  /** on a clear picture, cutting back to skin rubs the cloth out */
  const cut = (s: string) => { c.globalCompositeOperation = !skin && s === SKIN ? 'destination-out' : 'source-over'; };
  c.drawImage(bareSkin, 0, 0, spec.w, spec.h); fabricShow = weave;
  const wrap = (f: (dx: number) => void) => { f(0); f(-spec.w); f(spec.w); };
  for (const o of ops) {
    if (o.z !== spec.zone) continue;
    cut('col' in o ? o.col : '');
    if (o.k === 'band') {
      const y0 = Math.max(o.y0, spec.y0), y1 = Math.min(o.y1, spec.y1); if (y1 <= y0) continue;
      const ya = row(spec, y1), yb = row(spec, y0), a0 = o.az === undefined ? -180 : o.az - (o.hw ?? 0), a1 = o.az === undefined ? 180 : o.az + (o.hw ?? 0), x0 = px(spec, a0), w = Math.max(1, px(spec, a1) - x0);
      c.fillStyle = colour(o.col); wrap((dx) => { c.fillRect(x0 + dx, ya, w, yb - ya); if (o.fab && o.col !== SKIN) overlay(c, o.fab, x0 + dx, ya, w, yb - ya); });
    } else if (o.k === 'poly') {
      c.fillStyle = colour(o.col); c.beginPath(); o.pts.forEach(([a, y], i) => (i ? c.lineTo(px(spec, a), row(spec, y)) : c.moveTo(px(spec, a), row(spec, y)))); c.closePath(); c.fill();
    } else if (o.k === 'dots') {
      c.fillStyle = colour(o.col); const ry = (o.r / (spec.y1 - spec.y0)) * spec.h, rx = (o.r / (2 * Math.PI * spec.rad)) * spec.w;
      for (const y of o.ys) if (y >= spec.y0 && y <= spec.y1) wrap((dx) => { c.beginPath(); c.ellipse(px(spec, o.az) + dx, row(spec, y), rx, ry, 0, 0, 7); c.fill(); });
    } else if (o.k === 'pat') {
      const y0 = Math.max(o.y0, spec.y0), y1 = Math.min(o.y1, spec.y1); if (y1 > y0 && (skin || o.col !== SKIN)) pattern(c, o.pat, o.col === SKIN ? skin : o.col, o.sz, 0, row(spec, y1), spec.w, row(spec, y0) - row(spec, y1), spec);
    }
  }
  c.globalCompositeOperation = 'source-over';
  return el;
}
