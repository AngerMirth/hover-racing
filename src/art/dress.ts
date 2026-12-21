import * as THREE from 'three';
import { SKIN, type Fab, type Op, type Zone } from './wardrobe.ts';

/**
 * The painter and the body parts it paints. Every part that wears cloth is a surface of revolution whose texture rows run in a straight line up the part, so a garment's
 * "y" (from wardrobe.ts) is simply a row in the picture, and whose texture columns run round it (the middle of the picture faces the front). The wardrobe says what goes where;
 * this file only turns that into pixels.
 */
export interface PartSpec { zone: Zone; y0: number; y1: number; w: number; h: number; /** the part's radius, for the width of round things like buttons */ rad: number }

/** a surface of revolution through (radius, height) points. The picture's rows follow height; its middle column faces +z; `flip` mirrors it for the right hand side of the body */
export function tube(prof: [number, number][], seg = 24, flip = false, range?: [number, number]): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg), ys = prof.map((p) => p[1]), lo = range ? range[0] : Math.min(...ys), hi = range ? range[1] : Math.max(...ys), uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (pos.getY(i) - lo) / (hi - lo || 1));
  g.rotateY(Math.PI); // the seam goes to the back
  if (flip) for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  return g;
}
/** a capsule-like profile: radius r from y0 to y1 with round ends (hemispheres of radius r, or an ellipse when the ends are shorter) */
export function capsuleProfile(r: number, y0: number, y1: number, steps = 8, endR = r): [number, number][] {
  const p: [number, number][] = [[0, y0]];
  for (let i = 1; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; p.push([Math.sin(a) * r, y0 + endR - Math.cos(a) * endR]); }
  for (let i = 1; i <= steps; i++) { const a = (i / steps) * Math.PI / 2; p.push([Math.cos(a) * r, y1 - endR + Math.sin(a) * endR]); }
  p.push([0, y1]); return p;
}
/** the chest: a capsule, with a bust pushed out of the front when `female`; the texture flows over it unbroken */
export function chestGeo(female: boolean): THREE.BufferGeometry {
  const g = tube(capsuleProfile(0.165, -0.315, 0.315, 9, 0.165), 28);
  if (!female) return g;
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (z <= 0) continue; for (const s of [-1, 1]) { const d = Math.hypot((x - s * 0.075) / 0.064, (y - 0.055) / 0.064); if (d < 1) { const k = Math.cos(d * Math.PI / 2); pos.setZ(i, z + 0.07 * k * k); } } }
  g.computeVertexNormals();
  // the seam is at the back where nothing moved, but computeVertexNormals would crease it: average the two seam columns
  const n = g.attributes.normal as THREE.BufferAttribute, per = 20, cols = 28;
  for (let j = 0; j < per; j++) { const a = j, b = cols * per + j, x = (n.getX(a) + n.getX(b)) / 2, y = (n.getY(a) + n.getY(b)) / 2, z = (n.getZ(a) + n.getZ(b)) / 2; n.setXYZ(a, x, y, z); n.setXYZ(b, x, y, z); }
  return g;
}

// ---------- painting
const px = (spec: PartSpec, az: number) => (0.5 + az / 360) * spec.w, row = (spec: PartSpec, y: number) => (1 - (y - spec.y0) / (spec.y1 - spec.y0)) * spec.h;
function overlay(c: CanvasRenderingContext2D, fab: Fab | undefined, x: number, y: number, w: number, h: number) {
  if (!fab || w <= 0 || h <= 0) return; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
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
export function paintTexture(spec: PartSpec, ops: Op[], skin: string): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(paintCanvas(spec, ops, skin)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function paintCanvas(spec: PartSpec, ops: Op[], skin: string): HTMLCanvasElement {
  const el = document.createElement('canvas'); el.width = spec.w; el.height = spec.h; const c = el.getContext('2d')!;
  const colour = (s: string) => (s === SKIN ? skin : s);
  c.fillStyle = skin; c.fillRect(0, 0, spec.w, spec.h);
  const wrap = (f: (dx: number) => void) => { f(0); f(-spec.w); f(spec.w); };
  for (const o of ops) {
    if (o.z !== spec.zone) continue;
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
      const y0 = Math.max(o.y0, spec.y0), y1 = Math.min(o.y1, spec.y1); if (y1 > y0) pattern(c, o.pat, colour(o.col), o.sz, 0, row(spec, y1), spec.w, row(spec, y0) - row(spec, y1), spec);
    }
  }
  return el;
}
