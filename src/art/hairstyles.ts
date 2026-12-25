/**
 * The hair styles the free pack has no model for, made from the pack's own long hair so they share its look: flat matte locks with the same strand picture.
 * Positions are worked in "skull units": 1 is the edge of the skull, y 0 is eye level and 1 the crown, +z the face.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HairStyle } from './people.ts';

export interface HairPart { geo: THREE.BufferGeometry; map: 'hair' | 'hair2'; /** a colour of its own (a tie), with no strand picture */ tie?: boolean }
export interface Skull { c: THREE.Vector3; r: THREE.Vector3 }

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** move every point of a model, thinking in skull units */
function shape(source: THREE.BufferGeometry, s: Skull, f: (u: THREE.Vector3) => void) {
  const g = source.clone(), p = g.getAttribute('position') as THREE.BufferAttribute, u = V();
  for (let i = 0; i < p.count; i++) {
    u.fromBufferAttribute(p, i).sub(s.c).divide(s.r); f(u); u.multiply(s.r).add(s.c); p.setXYZ(i, u.x, u.y, u.z);
  }
  g.computeVertexNormals();
  return g;
}
/** hold hair close to the head: nothing further than `k` skull units from its middle */
const hug = (u: THREE.Vector3, k: number) => { const d = Math.hypot(u.x, Math.max(0, u.y), u.z); if (d > k) { const f = k / d; u.x *= f; u.z *= f; if (u.y > 0) u.y *= f; } };

/** one tapered lock of hair along a curve, flattened like the pack's own, its strands running its length */
function lock(s: Skull, pts: number[][], width: number, thick: number, seed: number) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => V(x, y, z).multiply(s.r).add(s.c))), N = 14, M = 8, pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const u0 = (seed * 0.137) % 0.8;
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = curve.getPoint(t), along = curve.getTangent(t), out = c.clone().sub(s.c).setY((c.y - s.c.y) * 0.5).normalize(), side = along.clone().cross(out).normalize(), up = side.clone().cross(along).normalize();
    const k = Math.sin(Math.PI * (0.12 + 0.86 * t)) ** 0.7;
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2, q = c.clone().addScaledVector(side, Math.cos(a) * width * k * s.r.x).addScaledVector(up, Math.sin(a) * thick * k * s.r.x);
      pos.push(q.x, q.y, q.z); uv.push(u0 + 0.18 * (j < M / 2 ? j / (M / 2) : (M - j) / (M / 2)), 0.08 + t * 0.84);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/** a ring or knot placed on the head */
function placed(s: Skull, g: THREE.BufferGeometry, x: number, y: number, z: number) { const p = V(x, y, z).multiply(s.r).add(s.c); g.translate(p.x, p.y, p.z); return g; }

export const DERIVED: ReadonlySet<HairStyle> = new Set<HairStyle>(['quiff', 'bob', 'pony', 'bun', 'curly', 'mohawk']);

export function hairStyle(style: HairStyle, pick: (name: string) => THREE.BufferGeometry, s: Skull): HairPart[] {
  const long = () => pick('Hair_Long'), part = (geo: THREE.BufferGeometry, map: HairPart['map'] = 'hair2'): HairPart => ({ geo, map });
  /** a close cap over the whole scalp, under any style that draws hair away from it */
  const cap = (k = 1.035): HairPart => part(shape(mergeVertices(pick('Hair_Buzzed')), s, (u) => { u.x *= k; u.z *= k; if (u.y > 0) u.y *= k; }), 'hair');
  switch (style) {
    case 'bob': // the long cut stopped at the jaw, its ends turned under
      return [part(shape(long(), s, (u) => {
        if (u.y > -0.3) return;
        const d = clamp((-0.3 - u.y) / 1.2, 0, 1); u.y = -0.3 + (u.y + 0.3) * 0.44;
        const k = 1 + 0.08 * Math.sin(Math.PI * d) - 0.2 * d * d; u.x *= k; u.z = u.z * k + (u.z < 0 ? 0.05 * d : 0);
      }))];
    case 'quiff': // short and close at the back and sides, the front swept up and over
      return [cap(1.02), part(shape(long(), s, (u) => {
        if (u.y < 0.15) { u.y = 0.15 + (u.y - 0.15) * (u.z > 0.25 ? 0.05 : 0.24); }
        hug(u, u.y > 0.7 ? 1.14 : 1.08);
        const front = sm(0.1, 0.75, u.z) * sm(0.35, 0.8, u.y);
        u.y += 0.42 * front; u.z += 0.06 * front; u.x *= 1 - 0.15 * front;
      }))];
    case 'pony': { // drawn back to a tie, the lengths falling as a tail
      const gathered = shape(long(), s, (u) => {
        const w = sm(0.35, -0.35, u.y);
        if (w < 1) hug(u, 1.07);
        if (w <= 0) return;
        const d = clamp((0.2 - u.y) / 1.5, 0, 1), tail = V(u.x * (0.46 - 0.2 * d), u.y * 0.95, -1.28 - 0.42 * Math.sin(Math.PI * Math.min(1, d * 1.15)) + (u.z + 0.6) * 0.28);
        u.lerp(tail, w);
      });
      const out: HairPart[] = [cap(), part(gathered), { geo: placed(s, new THREE.TorusGeometry(s.r.x * 0.2, s.r.x * 0.075, 8, 16), 0, 0.1, -1.14), map: 'hair', tie: true }];
      for (let i = 0; i < 5; i++) { // the body of the tail, out of the tie and down to the nape
        const x = (i - 2) * 0.085, long = 1 - Math.abs(i - 2) * 0.09;
        out.push(part(lock(s, [[x * 0.3, 0.12, -1.08], [x * 0.9, 0.06, -1.44], [x * 1.3, -0.5 * long, -1.62], [x, -1.15 * long, -1.42 - (i % 2) * 0.1]], 0.17, 0.1, i + 5)));
      }
      return out;
    }
    case 'bun': { // drawn up into a knot at the back of the crown
      const gathered = shape(long(), s, (u) => {
        const w = sm(0.3, -0.4, u.y);
        hug(u, 1.07);
        if (w <= 0) return;
        const d = clamp((0.3 - u.y) / 1.6, 0, 1);
        u.lerp(V(u.x * 0.55, 0.3 + 0.28 * d, -1.0 - 0.02 * d), w);
      });
      const out: HairPart[] = [cap(), part(gathered)];
      for (let i = 0; i < 6; i++) { // the knot: locks wound round one another
        const a = (i / 6) * Math.PI * 2, ring = (b: number, k: number) => [Math.cos(a + b) * 0.48 * k, 0.76 + Math.sin(a + b) * 0.42 * k, -1.06 - 0.44 * (1 - k)];
        out.push(part(lock(s, [ring(0, 1), ring(0.9, 0.95), ring(1.8, 0.75), ring(2.7, 0.35)], 0.23, 0.13, i + 1)));
      }
      return out;
    }
    case 'curly': { // chin length, every lock waved
      const waved = shape(long(), s, (u) => {
        if (u.y < -0.45) u.y = -0.45 + (u.y + 0.45) * 0.5;
        const a = Math.atan2(u.x, u.z), low = sm(1.0, 0.2, u.y);
        const k = 1.05 + 0.11 * Math.sin(u.y * 9 + a * 5) * (0.35 + 0.65 * low) + 0.06 * low;
        const tw = 0.09 * Math.cos(u.y * 9 + a * 5) * low;
        const x = u.x * k + Math.cos(a) * tw, z = u.z * k - Math.sin(a) * tw; u.x = x; u.z = z; if (u.y > 0.6) u.y *= 1 + 0.05 * Math.sin(a * 7 + u.z * 6);
      });
      const out: HairPart[] = [part(waved)];
      for (let i = 0; i < 16; i++) { // loose curls round the edge
        const a = Math.PI * (0.38 + (i / 15) * 1.24), y = -0.55 - 0.18 * ((i * 7) % 3) / 2, r = 1.12, p = (t: number) => { const tw = t * 4.6; return [Math.sin(a) * r + Math.cos(tw) * 0.13 * Math.sin(a + 1.6), y + 0.4 - t * 0.62, Math.cos(a) * r + Math.cos(tw) * 0.13 * Math.cos(a + 1.6) + Math.sin(tw) * 0.1 * Math.cos(a)]; };
        out.push(part(lock(s, [p(0), p(0.25), p(0.5), p(0.75), p(1)], 0.13, 0.075, i + 3)));
      }
      return out;
    }
    case 'mohawk': { // clipped sides and a crest swept back
      const out: HairPart[] = [cap(1)];
      for (let i = 0; i < 11; i++) for (const dx of [-0.085, 0.085]) {
        const a = -0.95 + (i / 10) * 2.7 + (dx > 0 ? 0.08 : 0), at = (k: number, back: number) => [dx * (1.3 - k * 0.3), Math.cos(a + back) * k, -Math.sin(a + back) * k], tall = 1.5 - 0.28 * Math.abs(i - 3) / 5;
        out.push(part(lock(s, [at(0.96, 0), at(1.25, 0.08), at(tall, 0.34)], 0.13, 0.085, i * 2 + (dx > 0 ? 1 : 0))));
      }
      return out;
    }
    default: return [];
  }
}
