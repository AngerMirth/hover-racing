/**
 * The race suit as a garment of its own, not paint on the body.
 *
 * It is cut from the body's own surface along clean lines (neckline, wrists, ankles), so it bends exactly as the body does, then drawn taut over it like cloth:
 * muscle shapes vanish and hollows are bridged. The stand-up collar, belt, zip, shoulder tabs, cuffs and gloves are real raised pieces. The panels and piping are
 * worked out for every pixel on screen, so their edges stay sharp at any distance.
 */
import * as THREE from 'three';
import { toon, characterClothOutline } from './toon.ts';
import { inkFor } from './ubc.ts';
import { parseRef, type Pal, type Wear } from './wardrobe.ts';

export interface SuitColours { base: string; accent: string; trim: string }
export interface Kit { top: Pal | null; legs: Pal | null; boots: Pal | null; harness: Pal | null; /** the second cut of top: a chest band and twin sleeve stripes instead of side panels */ banded: boolean }

const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
/** a racing livery from a colourway: a dark suit, panels in the team colour, pale piping */
export function suitColours(p: Pal): SuitColours {
  const dim = lum(p.a) < 0.2, base = dim ? p.a : '#2a2c36';
  const chroma = (h: string) => { const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...c) - Math.min(...c) + (lum(h) > 0.3 ? 256 : 0); };
  const accent = dim ? (chroma(p.c) > chroma(p.b) ? p.c : p.b) : p.a; // (a dark colourway shows its brightest, strongest colour)
  return { base, accent, trim: lum(accent) > 0.75 ? '#8d93a0' : '#f4f2ec' };
}

/** which parts of an outfit are the new suit, and what is left for the wardrobe to paint as before */
export function kitFor(w: Wear, custom?: Pal): { kit: Kit | null; rest: Wear } {
  const rest = { ...w }, kit: Kit = { top: null, legs: null, boots: null, harness: null, banded: w.top.startsWith('race-top2') };
  const is = (slot: 'top' | 'bottom' | 'shoes' | 'extra', ids: string[]) => { const r = w[slot]; if (!ids.includes(r.split('.')[0])) return null; return r.endsWith('.mech') && custom ? custom : parseRef(r, slot)?.p ?? null; };
  if (!w.outer && (kit.top = is('top', ['race-top', 'race-top2']))) rest.top = ''; // (a coat over it hides it: the painted top does under there)
  if ((kit.legs = is('bottom', ['race-legs']))) rest.bottom = '';
  if ((kit.boots = is('shoes', ['race-boot']))) rest.shoes = '';
  if (kit.top && (kit.harness = is('extra', ['harness']))) rest.extra = '';
  return { kit: kit.top || kit.legs || kit.boots ? kit : null, rest };
}

// ---------------------------------------------------------------- a welded surface that can be cut
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type Skin = [number, number][];
/** P: where the point is on the body as modelled (designs are drawn by it). X: where the cloth is. N: which way is out. */
export interface Surf { P: THREE.Vector3[]; X: THREE.Vector3[]; N: THREE.Vector3[]; S: Skin[]; T: number[] }

export function weld(g: THREE.BufferGeometry): Surf {
  const pos = g.getAttribute('position'), bind = g.getAttribute('aBind'), nor = g.getAttribute('normal'), ji = g.getAttribute('skinIndex'), jw = g.getAttribute('skinWeight'), ix = g.getIndex()!.array;
  const id = new Map<string, number>(), of: number[] = [], s: Surf = { P: [], X: [], N: [], S: [], T: [] };
  for (let i = 0; i < pos.count; i++) {
    const p = V().fromBufferAttribute(pos, i), k = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
    let v = id.get(k);
    if (v === undefined) {
      v = s.P.length; id.set(k, v); s.X.push(p); s.P.push(bind ? V().fromBufferAttribute(bind, i) : p.clone()); s.N.push(V());
      const w: Skin = []; for (let c = 0; c < 4; c++) if (jw.getComponent(i, c) > 0) w.push([ji.getComponent(i, c), jw.getComponent(i, c)]); s.S.push(w);
    }
    of.push(v); s.N[v].add(V().fromBufferAttribute(nor, i));
  }
  s.N.forEach((n) => n.normalize());
  for (let i = 0; i < ix.length; i++) s.T.push(of[ix[i]]);
  return s;
}
function blend(a: Skin, b: Skin, t: number): Skin {
  const m = new Map<number, number>(); for (const [j, w] of a) m.set(j, (m.get(j) ?? 0) + w * (1 - t)); for (const [j, w] of b) m.set(j, (m.get(j) ?? 0) + w * t);
  const top = [...m].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((n, q) => n + q[1], 0) || 1; return top.map(([j, w]) => [j, w / sum]);
}
function between(s: Surf, a: number, b: number, t: number) {
  s.P.push(s.P[a].clone().lerp(s.P[b], t)); s.X.push(s.X[a].clone().lerp(s.X[b], t)); s.N.push(s.N[a].clone().lerp(s.N[b], t).normalize()); s.S.push(blend(s.S[a], s.S[b], t)); return s.P.length - 1;
}
/** keep the part where `f` is positive, splitting the triangles that cross its edge so the edge is clean (shares the vertex lists) */
export function cut(s: Surf, f: (i: number) => number): Surf {
  const val = new Map<number, number>(), at = (i: number) => { let v = val.get(i); if (v === undefined) val.set(i, (v = f(i))); return v; }, made = new Map<string, number>(), T: number[] = [];
  const cross = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let v = made.get(k); if (v === undefined) { v = between(s, a, b, at(a) / (at(a) - at(b))); val.set(v, 0); made.set(k, v); } return v; };
  for (let t = 0; t < s.T.length; t += 3) {
    const tri = [s.T[t], s.T[t + 1], s.T[t + 2]], inside = tri.map((i) => at(i) > 0), n = inside.filter(Boolean).length;
    if (n === 3) { T.push(...tri); continue; }
    if (n === 0) continue;
    const poly: number[] = [];
    for (let k = 0; k < 3; k++) { const a = tri[k], b = tri[(k + 1) % 3]; if (inside[k]) poly.push(a); if (inside[k] !== inside[(k + 1) % 3]) poly.push(cross(a, b)); }
    for (let k = 1; k + 1 < poly.length; k++) T.push(poly[0], poly[k], poly[k + 1]);
  }
  return { P: s.P, X: s.X, N: s.N, S: s.S, T };
}
/** each triangle into four */
export function finer(s: Surf): Surf {
  const made = new Map<string, number>(), T: number[] = [], mid = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let v = made.get(k); if (v === undefined) made.set(k, (v = between(s, a, b, 0.5))); return v; };
  for (let t = 0; t < s.T.length; t += 3) { const [a, b, c] = [s.T[t], s.T[t + 1], s.T[t + 2]], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); T.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  return { ...s, T };
}
/** the edges that belong to one triangle only */
function rim(T: number[]) {
  const n = new Map<string, [number, number, number]>();
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k], b = T[t + ((k + 1) % 3)], key = a < b ? `${a},${b}` : `${b},${a}`, e = n.get(key); if (e) e[2]++; else n.set(key, [a, b, 1]); }
  return [...n.values()].filter((e) => e[2] === 1);
}
/** draw the cloth taut: smooth it again and again, never letting it closer to the body than its ease */
function drawTaut(s: Surf, ease: (i: number) => number, rounds: number, floor?: (i: number, x: THREE.Vector3, hem: boolean) => void) {
  const near = new Map<number, Set<number>>(), edge = new Map<number, Set<number>>(), add = (m: Map<number, Set<number>>, a: number, b: number) => (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b);
  for (let t = 0; t < s.T.length; t += 3) for (let k = 0; k < 3; k++) { const a = s.T[t + k], b = s.T[t + ((k + 1) % 3)]; add(near, a, b); add(near, b, a); }
  for (const [a, b] of rim(s.T)) { add(edge, a, b); add(edge, b, a); }
  const used = [...near.keys()], e = new Map(used.map((i) => [i, ease(i)])), body = new Map(used.map((i) => [i, s.X[i].clone()])), now = used.map(() => V());
  for (const i of used) s.X[i] = body.get(i)!.clone().addScaledVector(s.N[i], e.get(i)!);
  const keep = (i: number) => {
    const x = s.X[i], b = body.get(i)!, n = s.N[i], d = (x.x - b.x) * n.x + (x.y - b.y) * n.y + (x.z - b.z) * n.z, want = e.get(i)!;
    if (d < want) x.addScaledVector(n, want - d);
    floor?.(i, x, edge.has(i));
  };
  for (let r = 0; r < rounds; r++) {
    used.forEach((i, u) => { const nb = edge.get(i) ?? near.get(i)!, avg = now[u].set(0, 0, 0); for (const j of nb) avg.add(s.X[j]); avg.divideScalar(nb.size).sub(s.X[i]).multiplyScalar(0.62).add(s.X[i]); });
    used.forEach((i, u) => { s.X[i].copy(now[u]); keep(i); });
  }
}
/** smooth normals of the cloth as it now lies */
function normals(s: Surf) {
  const sum = new Map<number, THREE.Vector3>(), f = V(), g = V();
  for (let t = 0; t < s.T.length; t += 3) {
    const [a, b, c] = [s.T[t], s.T[t + 1], s.T[t + 2]]; f.subVectors(s.X[b], s.X[a]).cross(g.subVectors(s.X[c], s.X[a]));
    for (const i of [a, b, c]) (sum.get(i) ?? sum.set(i, V()).get(i)!).add(f);
  }
  for (const [i, n] of sum) s.N[i] = n.normalize().lerp(s.N[i], 0.15).normalize();
}

// ---------------------------------------------------------------- collecting everything into one mesh
export const CLOTH = 0, BELT = 1, ZIP = 2, TAB = 3, CUFF = 4, COLLAR = 6, GLOVE = 7, PAD = 8, STRAP = 9, BUCKLE = 10, BOOT = 11, SOLE = 12, SHAFT = 13;
class Out {
  pos: number[] = []; nor: number[] = []; des: number[] = []; kind: number[] = []; uv: number[] = []; ji: number[] = []; jw: number[] = []; ix: number[] = [];
  vert(x: THREE.Vector3, n: THREE.Vector3, p: THREE.Vector3, skin: Skin, kind: number, u = 0, v = 0) {
    this.pos.push(x.x, x.y, x.z); this.nor.push(n.x, n.y, n.z); this.des.push(p.x, p.y, p.z); this.kind.push(kind); this.uv.push(u, v);
    for (let k = 0; k < 4; k++) { this.ji.push(skin[k]?.[0] ?? 0); this.jw.push(skin[k]?.[1] ?? 0); }
    return this.kind.length - 1;
  }
  /** a surface, lifted `lift` off the cloth; a lifted piece gets a wall round its edge so it reads as a thing with thickness */
  add(s: Surf, kind: number, lift = 0) {
    const map = new Map<number, number>(), put = (i: number) => { let v = map.get(i); if (v === undefined) map.set(i, (v = this.vert(s.X[i].clone().addScaledVector(s.N[i], lift), s.N[i], s.P[i], s.S[i], kind))); return v; };
    for (const i of s.T) this.ix.push(put(i));
    if (lift > 0.001) for (const [a, b] of rim(s.T)) {
      const hi = [a, b].map((i) => s.X[i].clone().addScaledVector(s.N[i], lift)), lo = [a, b].map((i) => s.X[i].clone().addScaledVector(s.N[i], -0.001));
      const n = V().subVectors(hi[1], hi[0]).cross(V().subVectors(lo[0], hi[0])).negate().normalize();
      const q = [this.vert(hi[0], n, s.P[a], s.S[a], kind, 1), this.vert(hi[1], n, s.P[b], s.S[b], kind, 1), this.vert(lo[0], n, s.P[a], s.S[a], kind, 1), this.vert(lo[1], n, s.P[b], s.S[b], kind, 1)];
      this.ix.push(q[0], q[2], q[1], q[1], q[2], q[3]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('aDes', this.des, 3); f('aKind', this.kind, 1); f('aUv', this.uv, 2); f('skinWeight', this.jw, 4);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.ji, 4)); g.setIndex(this.ix); return g;
  }
}

// ---------------------------------------------------------------- the suit
export interface Suit {
  /** is this point of the standing body wholly inside the garment (so the skin there need not be drawn) */
  covers: (p: THREE.Vector3) => boolean;
  mesh: THREE.SkinnedMesh | null; dispose: () => void;
}

/** `body` must be standing as modelled, already given its build, with `aBind` set */
export function buildSuit(body: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3, kit: Kit): Suit {
  const arm = at('upperarm_l'), elbow = Math.abs(at('lowerarm_l').x), wrist = at('hand_l'), wristX = Math.abs(wrist.x), armX = Math.abs(arm.x), armY = arm.y;
  const neck = at('neck_01'), pelvis = at('pelvis'), thigh = at('thigh_l'), knee = at('calf_l'), foot = at('foot_l');
  const waist = pelvis.y + 0.095, kx = armX / 0.212, ankle = foot.y + (kit.boots ? 0.04 : 0.012), crotch = thigh.y - 0.085, nz = neck.z - 0.004, NR = 0.05 + 0.028 * kx;
  const headBone = body.skeleton.bones.findIndex((b) => b.name === 'Head'), neckBone = body.skeleton.bones.findIndex((b) => b.name === 'neck_01');
  const neckField = (p: THREE.Vector3) => {
    const r = Math.hypot(p.x, p.z - nz), plane = neck.y + 0.006 - (p.z - nz) * 0.34;
    return Math.max(plane - p.y, Math.min(r - NR, neck.y + 0.042 - p.y));
  };
  const wristField = (p: THREE.Vector3) => wristX - 0.028 - Math.abs(p.x);
  const covers = (p: THREE.Vector3) => {
    if (kit.boots && p.y < foot.y + 0.048) return true;
    if (kit.top && p.y > waist + 0.012 && neckField(p) > 0.012) return true; // (the hands are inside the gloves)
    return !!kit.legs && p.y < waist - 0.012 && p.y > ankle - 0.02;
  };
  const whole = weld(body.geometry), out = new Out();
  if (kit.boots) boots(out, whole, body.skeleton, { foot, knee, kx });
  if (kit.top || kit.legs) {
  const inArm = (p: THREE.Vector3) => p.y > armY - 0.2 && Math.abs(p.x) > armX - 0.012 + Math.max(0, armY - p.y) * 0.55;
  let s = cut(whole, (i) => neckField(whole.P[i]));
  s = cut(s, (i) => wristField(s.P[i]));
  s = cut(s, (i) => s.P[i].y - (kit.legs ? ankle : waist - 0.03));
  if (!kit.top) s = cut(s, (i) => waist + 0.02 - s.P[i].y);
  s = finer(s);
  const track = (x: number, pts: [number, number][]) => { let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1); };
  drawTaut(
    s,
    (i) => {
      const p = s.P[i];
      if (inArm(p)) return 0.008 + 0.004 * Math.exp(-(((Math.abs(p.x) - elbow) / 0.07) ** 2));
      if (neckField(p) < 0.03) return 0.004; // snug where the collar is sewn on
      if (p.y < crotch + 0.06 && Math.abs(p.x) < 0.05) return 0.005;
      return p.y < waist ? 0.01 : 0.011;
    },
    26,
    (i, x, hem) => {
      const p = s.P[i], ax = Math.abs(p.x);
      if (hem) { if (inArm(p) && ax > wristX - 0.05) x.x = p.x; else if (p.y < ankle + 0.01 || neckField(p) < 0.01) x.y = p.y; }
      if (inArm(p) && ax > armX + 0.035) { // sleeves have their own width, gathered at the cuff
        const k = kx > 0.85 ? 1 : 0.86, R = k * track(ax, [[armX, 0.06], [(armX + elbow) / 2, 0.053], [elbow, 0.048], [elbow + (wristX - elbow) * 0.55, 0.044], [wristX - 0.05, 0.034], [wristX - 0.015, 0.029]]);
        const dy = x.y - (armY - 0.004), dz = x.z - arm.z, r = Math.hypot(dy, dz);
        if (r < R && r > 1e-4) { x.y = armY - 0.004 + (dy * R) / r; x.z = arm.z + (dz * R) / r; }
      } else if (p.y < knee.y + 0.12 && p.y < waist) { // trouser legs fall from the knee
        const k = clamp((p.y - foot.y) / (knee.y - foot.y), 0, 1), sx = Math.sign(p.x), cx = sx * Math.abs(foot.x + (knee.x - foot.x) * k), cz = foot.z + (knee.z - foot.z) * k;
        const dx = x.x - cx, dz = x.z - cz, r = Math.hypot(dx, dz), R = (kx > 0.85 ? 0.064 : 0.058) * track(k, [[0, 0.82], [0.1, 0.86], [0.3, 0.9], [0.6, 0.98], [1, 1.04], [1.25, 0]]);
        if (r < R && r > 1e-4) { x.x = cx + (dx * R) / r; x.z = cz + (dz * R) / r; }
      }
    },
  );
  normals(s);
  // the neckline, noted before the design coordinates move on to the cloth itself (so that seams and hems come out straight on it)
  const neckline = [...new Set(rim(s.T).flatMap(([a, b]) => [a, b]))].filter((i) => Math.abs(s.P[i].y - neck.y) < 0.08 && Math.hypot(s.P[i].x, s.P[i].z - nz) < NR + 0.075 && Math.abs(neckField(s.P[i])) < 0.004);
  for (const i of new Set(s.T)) s.P[i] = s.X[i].clone();
  out.add(s, CLOTH);

  /** a raised piece cut out of the cloth: kept where every field is positive */
  const piece = (from: Surf, kind: number, lift: number, ...fields: ((p: THREE.Vector3, i: number) => number)[]) => {
    let q = from; for (const f of fields) q = cut(q, (i) => f(q.P[i], i));
    out.add(q, kind, lift);
  };
  const band = (v: (p: THREE.Vector3) => number, lo: number, hi: number) => (p: THREE.Vector3) => Math.min(v(p) - lo, hi - v(p));
  const Y = (p: THREE.Vector3) => p.y, AX = (p: THREE.Vector3) => Math.abs(p.x);
  piece(s, BELT, 0.006, band(Y, waist - 0.023, waist + 0.023), (p) => (inArm(p) ? -1 : 1));
  piece(s, BUCKLE, 0.01, band(Y, waist - 0.014, waist + 0.014), (p) => Math.min(0.026 - Math.abs(p.x), p.z - pelvis.z - 0.03));
  if (kit.top) {
    piece(s, ZIP, 0.0035, (p) => 0.0065 - Math.abs(p.x), (p) => p.y - waist - 0.02, (p) => p.z - nz);
    // shoulder tabs, lying along the top of each shoulder
    piece(s, TAB, 0.007, band(AX, NR + 0.018, armX - 0.012), (p) => 0.025 - Math.abs(p.z - (arm.z + 0.006)), (p, i) => s.N[i].y - 0.5, (p) => p.y - armY + 0.02);
    piece(s, CUFF, 0.0045, band(AX, wristX - 0.074, wristX), (p) => p.y - armY + 0.2);
    if (kit.harness) {
      const line = (p: THREE.Vector3) => 0.032 + (NR + 0.04 - 0.032) * sm(waist, armY + 0.02, p.y);
      piece(s, STRAP, 0.0075, (p) => 0.017 - Math.abs(Math.abs(p.x) - line(p)), (p) => p.y - waist - 0.02, (p) => (inArm(p) ? -1 : 1));
    }
  }
  if (kit.legs) piece(s, CUFF, 0.0045, band(Y, ankle, ankle + 0.038));

  if (kit.top) {
    // ---- gloves: the hands, a skin's thickness out, with a pad over the knuckles and a gauntlet over the sleeve
    let g = cut(whole, (i) => Math.abs(whole.P[i].x) - (wristX - 0.038));
    g = cut(g, (i) => g.P[i].y - waist);
    drawTaut(g, (i) => (Math.abs(g.P[i].x) < wristX + 0.005 ? 0.01 : 0.0028), 2);
    normals(g); for (const i of new Set(g.T)) g.P[i] = g.X[i].clone(); out.add(g, GLOVE);
    piece(g, PAD, 0.0048, band(AX, wristX + 0.05, wristX + 0.092), (_p, i) => g.N[i].y - 0.35);
    piece(g, CUFF, 0.0065, band(AX, wristX - 0.038, wristX + 0.012));
    collar(out, whole, s, neckline, { neck, nz, headBone, neckBone });
  }
  }

  const geo = out.geometry(), mat = suitMaterial(kit, { arm, wristX, elbow, thigh, knee, foot, waist, crotch, neckY: neck.y, kx });
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'racesuit'; mesh.castShadow = true; mesh.frustumCulled = false;
  mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale); body.parent!.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(body.skeleton, body.bindMatrix);
  inkFor(mesh, undefined, characterClothOutline);
  return { covers, mesh, dispose: () => mat.dispose() };
}

/** a stand-up collar with a rounded top edge, open a finger's width at the front, built to the neckline the suit was cut along */
function collar(out: Out, whole: Surf, s: Surf, edge: number[], o: { neck: THREE.Vector3; nz: number; headBone: number; neckBone: number }) {
  if (edge.length < 8) return;
  const N = 72, around = (p: THREE.Vector3) => Math.atan2(p.x, p.z - o.nz), gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const open = 0.075; // half the gap at the throat, in radians
  const angle = Array.from({ length: N + 1 }, (_, j) => open + (j / N) * (Math.PI * 2 - 2 * open));
  const even = (v: number[], passes: number) => { for (let q = 0; q < passes; q++) v = v.map((x, j) => (v[Math.max(0, j - 1)] + 2 * x + v[Math.min(N, j + 1)]) / 4); return v; };
  // how thick the neck is, angle by angle, at a height
  const skin = [...new Set(whole.T)].filter((i) => Math.abs(whole.P[i].y - o.neck.y) < 0.1 && Math.hypot(whole.P[i].x, whole.P[i].z - o.nz) < 0.1 && !whole.S[i].some(([j, w]) => j === o.headBone && w > 0.55));
  const thick = (a: number, y: number) => { let r = 0.045; for (const i of skin) { const p = whole.X[i]; if (Math.abs(p.y - y) < 0.018 && gap(around(p), a) < 0.25) r = Math.max(r, Math.hypot(p.x, p.z - o.nz)); } return r; };
  // where the neckline runs
  const near = angle.map((a) => {
    let sum = 0, r = 0, y = 0;
    for (const i of edge) { const p = s.X[i], w = Math.exp(-((gap(around(p), a) / 0.2) ** 2)) + 1e-9; sum += w; r += w * Math.hypot(p.x, p.z - o.nz); y += w * p.y; }
    return { r: r / sum, y: y / sum };
  });
  const r = even(near.map((v) => v.r), 6), y = even(near.map((v) => v.y), 6);
  const h = angle.map((a, j) => (0.042 - 0.007 * Math.max(0, Math.cos(a))) * (j < 3 ? 0.8 + j * 0.067 : j > N - 3 ? 0.8 + (N - j) * 0.067 : 1));
  const nb = even(angle.map((a, j) => thick(a, y[j])), 5), nt = even(angle.map((a, j) => Math.max(thick(a, y[j] + h[j]), thick(a, y[j] + h[j] * 0.5))), 5);
  const rt = even(angle.map((_, j) => Math.max(nt[j] + 0.012, Math.min(r[j] - 0.012, nt[j] + 0.02))), 3), rb = even(angle.map((_, j) => Math.max(r[j] + 0.003, nb[j] + 0.014)), 3);
  // one set of bone weights all the way round, so that it turns as one stiff band
  const base: Skin = edge.reduce<Skin>((m, i, k) => blend(m, s.S[i], 1 / (k + 1)), []), stiff = blend(base, [[o.neckBone, 1]], 0.4);
  const rows = angle.map((a, j) => {
    const at = (rad: number, hy: number) => V(Math.sin(a) * rad, hy, o.nz + Math.cos(a) * rad);
    return [
      { x: at(rb[j] + 0.004, y[j] - 0.014), skin: base, v: -0.2 }, { x: at(rb[j], y[j] + 0.002), skin: base, v: 0 }, { x: at((rb[j] + rt[j]) / 2 + 0.001, y[j] + h[j] * 0.52), skin: blend(base, stiff, 0.5), v: 0.52 },
      { x: at(rt[j], y[j] + h[j] - 0.003), skin: stiff, v: 0.93 }, { x: at(rt[j] - 0.0028, y[j] + h[j] + 0.0012), skin: stiff, v: 1.05 }, { x: at(rt[j] - 0.0062, y[j] + h[j] - 0.001), skin: stiff, v: 1.15 }, { x: at(nb[j] + 0.002, y[j] - 0.004), skin: base, v: 1.3 },
    ];
  });
  const R = rows[0].length, first = out.kind.length;
  rows.forEach((row, j) => row.forEach((c, i) => {
    const up = row[Math.min(R - 1, i + 1)].x.clone().sub(row[Math.max(0, i - 1)].x), side = rows[Math.min(N, j + 1)][i].x.clone().sub(rows[Math.max(0, j - 1)][i].x);
    out.vert(c.x, side.cross(up).normalize(), c.x, c.skin, COLLAR, angle[j] / (Math.PI * 2), c.v);
  }));
  for (let j = 0; j < N; j++) for (let i = 0; i + 1 < R; i++) { const a = first + j * R + i, b = a + R; out.ix.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const j of [0, N]) for (let i = 1; i + 1 < R - 1; i++) out.ix.push(first + j * R, first + j * R + i, first + j * R + i + 1); // the two cut ends
}

/** ankle boots made to the measure of each foot: a shaped upper, a sole with a band of its own, and a padded ankle that the trouser leg goes into */
function boots(out: Out, whole: Surf, skeleton: THREE.Skeleton, o: { foot: THREE.Vector3; knee: THREE.Vector3; kx: number }) {
  const all = whole.X, bone = (n: string) => skeleton.bones.findIndex((b) => b.name === n);
  for (const [side, tag] of [[1, 'l'], [-1, 'r']] as [number, string][]) {
    const foot = bone(`foot_${tag}`), calf = bone(`calf_${tag}`);
    const pts = all.filter((p) => p.x * side > 0 && p.y < o.foot.y + 0.02);
    const z0 = Math.min(...pts.map((p) => p.z)) - 0.01, z1 = Math.max(...pts.map((p) => p.z)) + 0.012, N = 26, M = 24;
    // the outline of the foot, slice by slice, from heel to toe
    let cuts = Array.from({ length: N + 1 }, (_, j) => {
      const z = z0 + ((z1 - z0) * j) / N, near = pts.filter((p) => Math.abs(p.z - clamp(z, z0 + 0.022, z1 - 0.026)) < 0.018);
      const xs = near.map((p) => p.x), lo = Math.min(...xs), hi = Math.max(...xs);
      return { z, x: (lo + hi) / 2, w: (hi - lo) / 2 + 0.007, h: Math.max(...near.map((p) => p.y)) + 0.01 };
    });
    for (let q = 0; q < 3; q++) cuts = cuts.map((c, j) => { const a = cuts[Math.max(0, j - 1)], b = cuts[Math.min(N, j + 1)]; return { z: c.z, x: (a.x + 2 * c.x + b.x) / 4, w: (a.w + 2 * c.w + b.w) / 4, h: (a.h + 2 * c.h + b.h) / 4 }; });
    const skin: Skin = [[foot, 1]]; // (stiff, as a racing boot is; the toe bone is not posed by the rig)
    const round = (u: number) => { const e = u < 0.5 ? u / 0.14 : (1 - u) / 0.17; return e >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e) ** 2)); };
    const pow = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
    /** a tube of rings, lit by its own shape */
    const tube = (rings: { x: THREE.Vector3; skin: Skin; u: number; v: number }[][], kind: number, out_: number) => {
      const first = out.kind.length, R = rings[0].length, J = rings.length;
      rings.forEach((ring, j) => ring.forEach((c, i) => {
        const a = rings[j][(i + 1) % R].x.clone().sub(rings[j][(i + R - 1) % R].x), b = rings[Math.min(J - 1, j + 1)][i].x.clone().sub(rings[Math.max(0, j - 1)][i].x), n = a.cross(b).multiplyScalar(out_).normalize();
        out.vert(c.x, n, c.x, c.skin, kind, c.u, c.v);
      }));
      for (let j = 0; j + 1 < J; j++) for (let i = 0; i < R; i++) { const a = first + j * R + i, b = first + j * R + ((i + 1) % R); if (out_ > 0) out.ix.push(a, b, a + R, b, b + R, a + R); else out.ix.push(a, a + R, b, b, a + R, b + R); }
    };
    const upper = cuts.map((c, j) => {
      const u = j / N, k = Math.max(0.04, round(u)), base = 0.022, top = base + (Math.min(c.h, o.foot.y + 0.03) - base) * (0.35 + 0.65 * k);
      return Array.from({ length: M }, (_, i) => {
        const t = (i / M) * Math.PI * 2, sn = Math.sin(t), y = sn >= 0 ? base + (top - base) * pow(sn, 0.72) : base + 0.006 * sn;
        return { x: V(c.x + c.w * k * pow(Math.cos(t), 0.66), y, c.z), skin, u, v: y };
      });
    });
    tube(upper, BOOT, 1);
    const sole = cuts.map((c, j) => {
      const u = j / N, k = Math.max(0.06, round(u)), w = c.w * k + 0.0045 * Math.min(1, k * 3), toe = 0.012 * sm(0.72, 1, u), z = c.z + (j === 0 ? -0.003 : j === N ? 0.003 : 0);
      return ([[0.93, 0], [1, 0.004], [1.0, 0.0245], [0.9, 0.029], [-0.9, 0.029], [-1.0, 0.0245], [-1, 0.004], [-0.93, 0]] as const).map(([a, y]) => ({ x: V(c.x + a * w, y + toe, z), skin, u, v: y }));
    });
    tube(sole, SOLE, 1);
    // the ankle: a padded shaft round the leg
    const R = (o.kx > 0.85 ? 0.058 : 0.053), y0 = 0.05, y1 = o.foot.y + 0.088;
    const shaft = [[0, 0.93, 0], [0.22, 0.97, 0.22], [0.45, 0.98, 0.45], [0.72, 1.01, 0.72], [0.92, 1.06, 0.92], [1, 1.04, 1], [1.02, 0.96, 1.06], [0.9, 0.9, 1.1]].map(([h, r, v]) => {
      const y = y0 + (y1 - y0) * h, k = clamp((y - o.foot.y) / (o.knee.y - o.foot.y), 0, 1), cx = side * Math.abs(o.foot.x + (o.knee.x - o.foot.x) * k), cz = o.foot.z + (o.knee.z - o.foot.z) * k + 0.004;
      return Array.from({ length: M }, (_, i) => {
        const t = (i / M) * Math.PI * 2, fr = Math.cos(t), dip = 0.012 * sm(0.55, 1, h) * fr ** 2 * (fr < 0 ? 1.2 : 0.5);
        const w = sm(o.foot.y - 0.005, o.foot.y + 0.07, y), skin: Skin = w <= 0 ? [[foot, 1]] : w >= 1 ? [[calf, 1]] : [[foot, 1 - w], [calf, w]];
        return { x: V(cx + Math.sin(t) * R * r, y - dip, cz + fr * R * r * (fr > 0 ? 1.1 : 1.04)), skin, u: Math.min(i, M - i) / M, v }; // (u: how far round from the front, so that it runs on unbroken)
      });
    });
    tube(shaft, SHAFT, 1);
  }
}

// ---------------------------------------------------------------- the livery, per pixel
interface Marks { arm: THREE.Vector3; wristX: number; elbow: number; thigh: THREE.Vector3; knee: THREE.Vector3; foot: THREE.Vector3; waist: number; crotch: number; neckY: number; kx: number }

const GLSL = `
uniform float uBanded; uniform vec3 uBaseB; uniform vec3 uAccB; uniform vec3 uTrimB; uniform vec3 uBaseT; uniform vec3 uAccT; uniform vec3 uTrimT; uniform vec3 uBaseL; uniform vec3 uAccL; uniform vec3 uTrimL; uniform vec3 uStrap;
uniform vec3 mArm; uniform vec3 mThigh; uniform vec3 mKnee; uniform vec3 mFoot; uniform float mWristX; uniform float mElbow; uniform float mWaist; uniform float mCrotch; uniform float mNeckY; uniform float mKx;
varying vec3 vDes; varying float vKind; varying vec2 vUvS; float foldH = 0.0;
float noise3( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float n = dot( i, vec3( 1.0, 57.0, 113.0 ) );
  #define H3( k ) fract( sin( n + k ) * 43758.5453 )
  return mix( mix( mix( H3( 0.0 ), H3( 1.0 ), f.x ), mix( H3( 57.0 ), H3( 58.0 ), f.x ), f.y ), mix( mix( H3( 113.0 ), H3( 114.0 ), f.x ), mix( H3( 170.0 ), H3( 171.0 ), f.x ), f.y ), f.z ) * 2.0 - 1.0;
}
float hump( float x, float mid, float wide ) { float d = ( x - mid ) / wide; return exp( - d * d ); }
float run( float x, float a, float b, float ya, float yb ) { return mix( ya, yb, clamp( ( x - a ) / ( b - a ), 0.0, 1.0 ) ); }
float over( float d ) { float w = max( fwidth( d ) * 0.7, 1e-5 ); return smoothstep( -w, w, d ); }   // 1 where d is positive, with a soft edge one pixel wide
/** two stacked chevrons: the team's mark, about 2 units wide */
float emblem( vec2 p ) {
  float a = 0.17 - abs( p.y - ( 0.55 - abs( p.x ) * 0.75 ) ), b = 0.17 - abs( p.y - ( -0.05 - abs( p.x ) * 0.75 ) );
  return min( max( a, b ), 1.0 - abs( p.x ) );
}
vec3 livery() {
  vec3 p = vDes; float x = p.x, y = p.y, z = p.z, ax = abs( x ), s = x >= 0.0 ? 1.0 : -1.0, armX = abs( mArm.x ), armY = mArm.y;
  bool top = y > mWaist, arm = y > armY - 0.2 && ax > armX - 0.012 + max( 0.0, armY - y ) * 0.55;
  vec3 base = top ? uBaseT : uBaseL, acc = top ? uAccT : uAccL, trim = top ? uTrimT : uTrimL, c = base;
  int k = int( vKind + 0.5 );
  float panel = -1.0, seam = 1.0, detail = 0.0;
  if ( k == 1 ) { // belt
    c = acc; c = mix( c, trim, over( abs( y - mWaist ) - 0.0165 ) );
  } else if ( k == 2 ) { // zip
    c = mix( vec3( 0.16, 0.17, 0.2 ), vec3( 0.62, 0.65, 0.7 ), over( 0.0022 - ax ) * ( 0.65 + 0.35 * step( 0.5, fract( y * 260.0 ) ) ) );
  } else if ( k == 3 ) { // shoulder tab
    float across = z - ( mArm.z + 0.006 );
    c = acc; c = mix( c, base, over( 0.008 - abs( across ) ) ); c = mix( c, trim, over( 0.0022 - abs( abs( across ) - 0.0125 ) ) );
    c = mix( c, trim, over( emblem( vec2( across, ( armX - 0.04 ) - ax ) / 0.011 ) ) );
  } else if ( k == 4 ) { // cuffs
    bool low = y < armY - 0.2; float along = low ? y - mFoot.y - 0.059 : ax - ( mWristX - 0.055 );
    if ( !low && ax > mWristX - 0.037 ) along = ax - ( mWristX - 0.012 );
    c = base; c = mix( c, acc, over( 0.0055 - abs( along ) ) ); c = mix( c, trim, over( 0.0016 - abs( along - 0.0105 ) ) );
  } else if ( k == 6 ) { // collar
    float u = vUvS.x, v = vUvS.y, a = ( u > 0.5 ? u - 1.0 : u ) * 6.2831853;
    c = base; c = mix( c, acc, over( 0.17 - abs( v - 0.27 ) ) * over( abs( a ) - 0.55 ) ); c = mix( c, trim, over( 0.045 - abs( v - 0.5 ) ) * over( abs( a ) - 0.55 ) );
    c = mix( c, trim, over( emblem( vec2( ( a - 0.3 ) * 0.062, ( v - 0.46 ) * 0.04 ) / 0.011 ) ) );
    if ( v > 1.14 ) c = base * 0.7;
  } else if ( k == 7 ) { // gloves
    float t = ax - mWristX;
    c = base * 0.82; c = mix( c, acc, over( 0.0035 - abs( z - mArm.z - 0.012 ) ) * over( t - 0.01 ) * over( y - mArm.y - 0.004 ) );
    c = mix( c, acc * 0.8, over( t - 0.152 ) );
  } else if ( k == 8 ) { // knuckle pad
    c = acc; c = mix( c, base, over( 0.0022 - abs( abs( z - mArm.z - 0.008 ) - 0.012 ) ) ); c = mix( c, trim, over( 0.0022 - abs( ax - mWristX - 0.059 ) ) );
  } else if ( k == 9 ) {
    c = uStrap;
  } else if ( k == 10 ) { // buckle
    c = vec3( 0.55, 0.58, 0.64 ); c = mix( c, base, over( emblem( vec2( x, y - mWaist ) / 0.012 ) ) );
  } else if ( k == 11 ) { // boot: u runs heel to toe
    float u = vUvS.x, line = y - ( 0.042 + 0.062 * pow( 1.0 - u, 1.6 ) );
    c = uBaseB; c = mix( c, uAccB, over( 0.0105 - abs( line ) ) * over( 0.86 - u ) ); c = mix( c, uTrimB, over( 0.0022 - abs( line - 0.0145 ) ) * over( 0.84 - u ) );
    c = mix( c, c * 0.5 + 0.03, over( 0.012 - abs( u - 0.76 ) ) * 0.8 );
    if ( u < 0.14 ) c = mix( c, uAccB, over( 0.075 - y ) );
  } else if ( k == 12 ) { // sole
    c = mix( vec3( 0.035, 0.037, 0.045 ), uTrimB, over( 0.007 - abs( y - 0.0165 ) ) );
    c = mix( c, uAccB, over( 0.0022 - abs( y - 0.0165 ) ) * over( 0.3 - vUvS.x ) );
  } else if ( k == 13 ) { // ankle shaft: v runs up, u round (0 at the front, 0.5 at the back)
    float v = vUvS.y, side = abs( vUvS.x - 0.25 );
    c = uBaseB; c = mix( c, uAccB, over( 0.12 - abs( v - 0.62 - side * 0.5 ) ) ); c = mix( c, uTrimB, over( 0.035 - abs( v - 0.82 - side * 0.5 ) ) );
    c = mix( c, uAccB, over( v - 0.93 ) );
    if ( v > 1.04 ) c = uBaseB * 0.6;
  } else if ( arm ) {
    float t = clamp( ( ax - armX ) / ( mWristX - armX ), 0.0, 1.0 ), th = atan( z - mArm.z, y - ( armY - 0.004 ) );   // 0: outside of a hanging arm, +: its front
    float half_ = run( t, 0.05, 0.9, 0.82, 0.42 ), d = half_ - abs( th - run( t, 0.0, 1.0, 0.55, 0.85 ) );
    if ( uBanded > 0.5 ) { float mid = run( t, 0.0, 1.0, 0.45, 0.75 ); d = max( 0.19 - abs( th - mid ), 0.075 - abs( th - mid - 0.46 ) ); }
    panel = d * 0.045;
    panel = min( panel, ( t - 0.07 - max( 0.0, th ) * 0.03 ) * 0.25 );
    seam = min( abs( ax - mElbow + 0.035 ), abs( ax - mElbow - 0.035 ) ) + ( th < -0.3 ? 0.0 : 1.0 );
  } else if ( y < mWaist ) {
    float t = clamp( ( mThigh.y - y ) / ( mThigh.y - mFoot.y ), 0.0, 1.0 ), cx = abs( mThigh.x ) + ( abs( mFoot.x ) - abs( mThigh.x ) ) * t;
    float cz = y > mKnee.y ? mThigh.z + ( mKnee.z - mThigh.z ) * clamp( ( mThigh.y - y ) / ( mThigh.y - mKnee.y ), 0.0, 1.0 ) : mKnee.z + ( mFoot.z - mKnee.z ) * clamp( ( mKnee.y - y ) / ( mKnee.y - mFoot.y ), 0.0, 1.0 );
    float th = atan( z - cz, s * x - cx );   // 0: the outside of the leg, +: its front
    float half_ = y > mKnee.y ? run( y, mKnee.y, mWaist, 0.46, 0.66 ) : run( y, mFoot.y, mKnee.y, 0.4, 0.46 ), r = run( y, mFoot.y, mWaist, 0.052, 0.1 );
    panel = ( half_ - abs( th - 0.08 ) ) * r;
    seam = min( abs( y - mKnee.y - 0.062 ), abs( y - mKnee.y + 0.05 ) ) + ( sin( th ) > 0.35 ? 0.0 : 1.0 );
    detail = ( half_ - abs( th - 0.08 ) - 0.2 ) * r;
  } else {
    float sx = mKx * ( y < mWaist + 0.14 ? run( y, mWaist, mWaist + 0.14, 0.106, 0.113 ) : run( y, mWaist + 0.14, armY - 0.07, 0.113, 0.168 ) );
    panel = min( ax - sx, armY - 0.095 + ( ax - 0.11 * mKx ) * 0.75 - y );
    // a flash from beside the collar out over each shoulder
    float line = mNeckY - 0.05 - ( ax - 0.05 * mKx ) * 0.6;
    float flash = min( 0.012 - abs( y - line ), ax - 0.048 * mKx );
    panel = max( panel, flash );
    if ( uBanded > 0.5 ) panel = max( 0.024 - abs( y - ( armY - 0.185 ) ), min( 0.007 - abs( y - ( armY - 0.228 ) ), 1.0 ) );
    seam = abs( y - mWaist - 0.075 ) + ( z < mArm.z ? 0.0 : 1.0 );
    if ( uBanded > 0.5 && z > mArm.z && x < -0.035 && x > -0.12 * mKx ) seam = min( seam, abs( y - ( armY - 0.115 ) ) ); // a zipped chest pocket
    // the mark on the left of the chest and large across the back
    if ( z > mArm.z ) c = mix( c, trim, over( emblem( vec2( x - 0.072 * mKx, y - ( armY - 0.118 ) ) / ( 0.022 * mKx ) ) ) );
    else c = mix( c, trim, over( emblem( vec2( x, y - ( armY - 0.13 ) ) / ( 0.06 * mKx ) ) ) );
  }
  if ( k == 0 ) {
    c = mix( c, acc, over( panel ) );
    c = mix( c, trim, over( 0.0031 - abs( panel ) ) );
    if ( detail != 0.0 ) c = mix( c, base, over( 0.0014 - abs( detail ) ) * 0.7 );
    c = mix( c, mix( c * 0.55, vec3( 0.12 ), 0.25 ), over( 0.0014 - seam ) );
  }
  // how the cloth folds where the body bends, and the faint give of the fabric everywhere
  float foot = max( length( dFdx( p ) ), length( dFdy( p ) ) ), w = noise3( p * 22.0 ), f = noise3( p * 12.0 ) * 0.0016;
  if ( k == 0 ) {
    if ( arm ) f += hump( ax, mElbow, 0.05 ) * sin( ax * 190.0 + z * 40.0 + w * 3.0 ) * 0.0024 + hump( ax, mWristX - 0.085, 0.03 ) * sin( ax * 260.0 + w * 2.5 ) * 0.0016;
    else f += hump( y, mWaist + 0.055, 0.03 ) * sin( y * 190.0 + x * 30.0 + w * 3.0 ) * 0.0018 + hump( y, mKnee.y, 0.055 ) * ( z < mKnee.z ? 1.0 : 0.35 ) * sin( y * 175.0 + x * 25.0 + w * 3.0 ) * 0.0024
      + hump( y, mFoot.y + 0.1, 0.05 ) * sin( y * 160.0 + z * 30.0 + w * 3.0 ) * 0.003 + hump( y, mCrotch - 0.01, 0.05 ) * sin( ( y - ax * 0.7 ) * 170.0 + w * 2.5 ) * 0.002;
  }
  foldH = k == 6 ? 0.0 : f * ( 1.0 - smoothstep( 0.004, 0.012, foot ) );
  return c * ( 1.0 + clamp( foldH / 0.004, -1.0, 1.0 ) * 0.06 );
}
`;

function suitMaterial(kit: Kit, m: Marks) {
  const mat = toon({ color: '#ffffff', spec: 0, person: true, side: THREE.DoubleSide }); // (no hard highlight: on black cloth it shows as blotches)
  const col = (hex: string) => ({ value: new THREE.Color(hex) }), t = suitColours(kit.top ?? kit.legs ?? kit.boots!), l = suitColours(kit.legs ?? kit.top ?? kit.boots!), o = suitColours(kit.boots ?? kit.legs ?? kit.top!);
  const u = {
    uBaseB: col(o.base), uAccB: col(o.accent), uTrimB: col(o.trim), uBaseT: col(t.base), uAccT: col(t.accent), uTrimT: col(t.trim), uBaseL: col(l.base), uAccL: col(l.accent), uTrimL: col(l.trim), uStrap: col(kit.harness && lum(kit.harness.a) > 0.3 ? kit.harness.a : '#5c616e'),
    uBanded: { value: kit.banded ? 1 : 0 }, mArm: { value: m.arm.clone().setX(Math.abs(m.arm.x)) }, mThigh: { value: m.thigh.clone() }, mKnee: { value: m.knee.clone() }, mFoot: { value: m.foot.clone() },
    mWristX: { value: m.wristX }, mElbow: { value: m.elbow }, mWaist: { value: m.waist }, mCrotch: { value: m.crotch }, mNeckY: { value: m.neckY }, mKx: { value: m.kx },
  };
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aDes; attribute float aKind; attribute vec2 aUv; varying vec3 vDes; varying float vKind; varying vec2 vUvS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDes = aDes; vKind = aKind; vUvS = aUv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = livery();')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dx = dFdx( - vViewPosition ), dy = dFdy( - vViewPosition ), r1 = cross( dy, normal ), r2 = cross( normal, dx ); float det = dot( dx, r1 );
        vec3 slope = sign( det ) * ( dFdx( foldH ) * r1 + dFdy( foldH ) * r2 ); normal = normalize( abs( det ) * normal - slope * 0.9 ); }`);
  };
  mat.customProgramCacheKey = () => 'toon-v4-suit';
  return mat;
}
