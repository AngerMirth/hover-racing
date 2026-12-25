/**
 * The hair styles the free pack has no model for, made from the pack's own long hair so they share its look: flat matte locks with the same strand picture.
 * Positions are worked in "skull units": 1 is the edge of the skull, y 0 is eye level and 1 the crown, +z the face.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HairStyle } from './people.ts';
import { weld, cut, finer } from './racesuit.ts';

export interface HairPart { geo: THREE.BufferGeometry; map: 'hair' | 'hair2'; /** a colour of its own (a tie), with no strand picture */ tie?: boolean; /** it goes with the lips and jaw (a beard) */ moves?: boolean }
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

// ---------------------------------------------------------------- a scalp of our own, with a clean hairline
/** how high the hairline runs (skull units) at each angle round from the middle of the forehead: brow, temples, sideburn, over the ear, down to the nape */
const HAIRLINE: [number, number][] = [[0, 0.64], [0.45, 0.66], [0.75, 0.61], [1.0, 0.44], [1.15, 0.16], [1.3, 0.0], [1.48, 0.2], [1.7, 0.27], [1.95, 0.16], [2.2, -0.2], [2.5, -0.48], [Math.PI, -0.56]];
const straight = (a: number) => {
  let i = 0; while (i < HAIRLINE.length - 2 && a > HAIRLINE[i + 1][0]) i++;
  const [a0, y0] = HAIRLINE[i], [a1, y1] = HAIRLINE[i + 1]; return y0 + (y1 - y0) * clamp((a - a0) / (a1 - a0), 0, 1);
};
/** the same with its corners rounded off */
const hairline = (a: number) => [-0.09, -0.045, 0, 0.045, 0.09].reduce((n, d) => n + straight(Math.abs(a + d)), 0) / 5;

/** the hair lying on the head itself: cut from the head's own surface along the hairline, thinning to nothing at its edge */
function scalp(head: THREE.BufferGeometry, s: Skull, thick: number) {
  const unit = (p: THREE.Vector3) => p.clone().sub(s.c).divide(s.r), field = (p: THREE.Vector3) => { const u = unit(p); return u.y - hairline(Math.abs(Math.atan2(u.x, u.z))); };
  let m = weld(head);
  m = cut(m, (i) => field(m.X[i]) + 0.2); // (roughly first, so that only the head is divided finely)
  m = finer(finer(m));
  m = cut(m, (i) => field(m.X[i]));
  const map = new Map<number, number>(), pos: number[] = [], uv: number[] = [], ix: number[] = [], out: THREE.Vector3[] = [];
  for (const i of m.T) {
    let v = map.get(i);
    if (v === undefined) {
      map.set(i, (v = map.size));
      const p = m.X[i].clone().addScaledVector(m.N[i], 0.0012 + thick * sm(0, 0.2, field(m.X[i]))), u = unit(p);
      out.push(p); pos.push(p.x, p.y, p.z); uv.push(clamp(0.5 + u.x * 0.36, 0.02, 0.98), clamp(0.5 + Math.atan2(u.z, u.y) * 0.19, 0.02, 0.98));
    }
    ix.push(v);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  /** a point `lift` metres above the hair in the direction of a skull-unit point, given back in skull units */
  const on = (x: number, y: number, z: number, lift = 0): number[] => {
    const d = V(x, y, z).multiply(s.r).normalize(), v = V(); let best = -2, r = 0;
    for (const p of out) { const k = v.subVectors(p, s.c).normalize().dot(d); if (k > best) { best = k; r = p.distanceTo(s.c); } }
    return d.multiplyScalar(r + lift).divide(s.r).toArray();
  };
  return { geo: g, on };
}

// ---------------------------------------------------------------- beards that lie on the face
type Mouth = { slit: number; corner: number };
/** the upper and lower edges of a trimmed beard (metres from the line of the mouth) at each angle round from the chin */
const CHEEK: [number, number][] = [[0, 0.018], [0.2, 0.017], [0.42, 0.013], [0.55, 0.004], [0.75, 0.007], [1.0, 0.024], [1.1, 0.045], [1.2, 0.085], [1.3, 0.095], [Math.PI, 0.095]];
const JAW: [number, number][] = [[0, -0.05], [0.5, -0.046], [0.8, -0.033], [1.05, -0.02], [1.3, 0], [Math.PI, 0]];
const along = (line: [number, number][], a: number) => {
  let i = 0; while (i < line.length - 2 && a > line[i + 1][0]) i++;
  const [a0, y0] = line[i], [a1, y1] = line[i + 1]; return y0 + (y1 - y0) * clamp((a - a0) / (a1 - a0), 0, 1);
};
/** where a beard grows, on any head: how far (metres) a point of the face lies inside its edge, negative outside. Lips, ears and neck are left bare. */
export function beardField(s: Skull, mouth: Mouth) {
  const k = s.r.y / 0.1115; // (a smaller head has a smaller beard)
  return (p: THREE.Vector3) => {
    const a = Math.abs(Math.atan2(p.x / s.r.x, (p.z - s.c.z) / s.r.z)), y = p.y - mouth.slit;
    const lips = (Math.hypot(p.x / (mouth.corner + 0.003 * k), y / ((y > 0 ? 0.0085 : 0.0125) * k)) - 1) * 0.009 * k;
    const front = p.z - s.c.z - (0.005 + 0.043 * k * sm(-0.022 * k, -0.042 * k, y));
    return Math.min(k * along(CHEEK, a) - y, y - k * along(JAW, a), (1.36 - a) * 0.03, lips, front);
  };
}
/** the beards made here; the others are the pack's one beard */
export const ON_FACE: ReadonlySet<string> = new Set(['short', 'goatee']);
/** a close-trimmed beard or a goatee: cut from the face's own surface, so that it follows the chin and jaw. `like` is the pack's beard, whose strand picture it borrows. */
export function faceBeard(style: string, head: THREE.BufferGeometry, s: Skull, mouth: Mouth, like: THREE.BufferGeometry) {
  const all = beardField(s, mouth), goatee = style === 'goatee';
  const field = goatee ? (p: THREE.Vector3) => Math.min(all(p), mouth.corner + 0.004 - Math.abs(p.x)) : all; // (the moustache and chin alone)
  let m = weld(head);
  m = cut(m, (i) => field(m.X[i]) + 0.012);
  m = finer(finer(m));
  m = cut(m, (i) => field(m.X[i]));
  like.computeBoundingBox();
  const t = like.getAttribute('uv'), lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (let i = 0; i < t.count; i++) [t.getX(i), t.getY(i)].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
  const inUv = (k: number, f: number) => lo[k] + (hi[k] - lo[k]) * clamp(f, 0.05, 0.95);
  const map = new Map<number, number>(), pos: number[] = [], uv: number[] = [], ix: number[] = [];
  for (const i of m.T) {
    let v = map.get(i);
    if (v === undefined) {
      map.set(i, (v = map.size));
      const q = m.X[i], y = q.y - mouth.slit, chin = sm(-0.016, -0.036, y) * sm(0.04, 0.008, Math.abs(q.x));
      const p = q.clone().addScaledVector(m.N[i], 0.0007 + (0.0026 + (goatee ? 0.0042 : 0.0018) * chin) * sm(0, 0.007, field(q)));
      pos.push(p.x, p.y, p.z); uv.push(inUv(0, 0.5 + p.x * 6), inUv(1, 0.5 - y * 6));
    }
    ix.push(v);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

export const DERIVED: ReadonlySet<HairStyle> = new Set<HairStyle>(['crop', 'quiff', 'bob', 'pony', 'bun', 'curly', 'mohawk']);

export function hairStyle(style: HairStyle, pick: (name: string) => THREE.BufferGeometry, s: Skull): HairPart[] {
  const long = () => pick('Hair_Long'), part = (geo: THREE.BufferGeometry, map: HairPart['map'] = 'hair2'): HairPart => ({ geo, map });
  const cap = (thick: number) => { const c = scalp(pick('body'), s, thick); return { part: part(c.geo), on: c.on }; };
  /** locks drawn back from all round the hairline to one place, as hair is when it is tied */
  const gathered = (on: ReturnType<typeof scalp>['on'], to: number[]) => [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 2.3, -2.3, 2.7, -2.7, Math.PI].map((a, i) => {
    const from = V(Math.sin(a), hairline(Math.abs(a)) + 0.1, Math.cos(a)).normalize(), end = V(to[0], to[1], to[2]).normalize();
    return part(lock(s, [0, 0.33, 0.66, 1].map((t) => { const d = from.clone().lerp(end, t).normalize(); return on(d.x, d.y, d.z, t === 0 ? -0.001 : 0.004); }), 0.17, 0.045, i + 2));
  });
  switch (style) {
    case 'bob': // the long cut stopped at the jaw, its ends turned under
      return [part(shape(long(), s, (u) => {
        if (u.y > -0.3) return;
        const d = clamp((-0.3 - u.y) / 1.2, 0, 1); u.y = -0.3 + (u.y + 0.3) * 0.44;
        const k = 1 + 0.08 * Math.sin(Math.PI * d) - 0.2 * d * d; u.x *= k; u.z = u.z * k + (u.z < 0 ? 0.05 * d : 0);
      }))];
    case 'crop': return [cap(0.0065).part];
    case 'quiff': { // short and close at the back and sides, the front swept up and over
      const c = cap(0.006), out: HairPart[] = [c.part];
      for (let i = 0; i < 11; i++) {
        const x = (i - 5) * 0.135, z = Math.sqrt(1 - x * x), high = 0.034 * (1 - (x / 0.8) ** 2) + 0.008;
        out.push(part(lock(s, [c.on(x, 0.68, z, -0.002), c.on(x * 0.96, 0.95, z * 0.78, high), c.on(x * 0.86 - 0.06, 1.0, 0.2, high * 0.75), c.on(x * 0.8 - 0.1, 0.95, -0.4, 0.002)], 0.17, 0.095, i + 4)));
      }
      return out;
    }
    case 'pony': { // drawn back to a tie, the lengths falling as a tail
      const c = cap(0.007), out: HairPart[] = [c.part, ...gathered(c.on, [0, 0.1, -1.14]), { geo: placed(s, new THREE.TorusGeometry(s.r.x * 0.2, s.r.x * 0.075, 8, 16), 0, 0.1, -1.14), map: 'hair', tie: true }];
      for (let i = 0; i < 7; i++) { // the tail, out of the tie and down to the nape
        const x = (i - 3) * 0.065, long = 1 - Math.abs(i - 3) * 0.07;
        out.push(part(lock(s, [[x * 0.3, 0.12, -1.08], [x * 0.9, 0.06, -1.44], [x * 1.3, -0.5 * long, -1.62], [x, -1.15 * long, -1.42 - (i % 2) * 0.1]], 0.18, 0.11, i + 5)));
      }
      return out;
    }
    case 'bun': { // drawn up into a knot at the back of the crown
      const c = cap(0.007), out: HairPart[] = [c.part, ...gathered(c.on, [0, 0.76, -1.06])];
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
      const out: HairPart[] = [cap(0.0025).part];
      for (let i = 0; i < 11; i++) for (const dx of [-0.085, 0.085]) {
        const a = -0.8 + (i / 10) * 2.3 + (dx > 0 ? 0.08 : 0), at = (k: number, back: number) => [dx * (1.3 - k * 0.3), Math.cos(a + back) * k, -Math.sin(a + back) * k], tall = 1.5 - 0.28 * Math.abs(i - 3) / 5;
        out.push(part(lock(s, [at(0.96, 0), at(1.25, 0.08), at(tall, 0.34)], 0.16, 0.085, i * 2 + (dx > 0 ? 1 : 0))));
      }
      return out;
    }
    default: return [];
  }
}
