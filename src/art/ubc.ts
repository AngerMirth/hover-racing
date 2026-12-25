/**
 * A trial of the Quaternius "Universal Base Characters" male (CC0; assets/models, packed by scripts/ubc-pack.py).
 * The body keeps its own skeleton. Clothes are cut from the body itself, so they bend with it. The walk is the game's own (gait.ts) laid
 * onto the bones. The free model has no face controls, so lids, brows, lips, jaw and eyes are moved here.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, characterOutline, characterSkinOutline } from './toon.ts';
import { TAU, advancePhase, blend as walkBlend, hipJoint, idlePose, stride, walkPose } from './gait.ts';
import { ANKLE_Y, ANKLE_Z, STAND_HIP, ik } from './pose.ts';
import type { FaceParams } from './expression.ts';

export { advancePhase, stride };
export interface Pack { scene: THREE.Group; tex: Record<'light' | 'dark' | 'eye' | 'hair', THREE.Texture> }
let loading: Promise<Pack> | null = null;
export function loadPack(base = 'models/'): Promise<Pack> {
  return (loading ??= (async () => {
    const images = new THREE.TextureLoader();
    const one = async (f: string) => { const t = await images.loadAsync(`${base}${f}.webp`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const [gltf, light, dark, eye, hair] = await Promise.all([new GLTFLoader().loadAsync(`${base}male.glb`), one('male-skin-light'), one('male-skin-dark'), one('eye'), one('hair')]);
    return { scene: gltf.scene as THREE.Group, tex: { light, dark, eye, hair } };
  })().catch((e) => { loading = null; throw e; }));
}

let moving: Promise<THREE.AnimationClip[]> | null = null;
/** Quaternius' ready-made animations (CC0; packed by scripts/ual-pack.py), made for the same skeleton */
export function loadMoves(base = 'models/'): Promise<THREE.AnimationClip[]> {
  return (moving ??= new GLTFLoader().loadAsync(`${base}moves.glb`).then((g) => g.animations).catch((e) => { moving = null; throw e; }));
}

export const UBC_HAIR = { Parted: 'Hair_SimpleParted', Buzzed: 'Hair_Buzzed', Long: 'Hair_Long', Buns: 'Hair_Buns' } as const;
export interface UbcOptions { skin?: 'light' | 'dark'; hair?: keyof typeof UBC_HAIR; hairColour?: string; beard?: boolean; suit?: string; trim?: string; accent?: string }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- clothes cut from the body
interface Pt { p: THREE.Vector3; n: THREE.Vector3; j: number[]; w: number[]; f: number /* how far the cloth stands off here to bridge a groove */ }
type Tri = [Pt, Pt, Pt];
const keyOf = (p: THREE.Vector3) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)},${Math.round(p.z * 1e4)}`;
function mix(a: Pt, b: Pt, t: number): Pt {
  const m = new Map<number, number>();
  a.j.forEach((j, i) => m.set(j, (m.get(j) ?? 0) + a.w[i] * (1 - t))); b.j.forEach((j, i) => m.set(j, (m.get(j) ?? 0) + b.w[i] * t));
  const top = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
  while (top.length < 4) top.push([0, 0]);
  return { p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), j: top.map((x) => x[0]), w: top.map((x) => x[1] / sum), f: a.f + (b.f - a.f) * t };
}
/** split every triangle that crosses d = 0, so that a colour or a hem can end in a clean line there */
function slice(tris: Tri[], d: (p: THREE.Vector3) => number): Tri[] {
  const out: Tri[] = [];
  for (const t of tris) {
    const s = t.map((v) => d(v.p));
    if (s.every((x) => x >= 0) || s.every((x) => x <= 0)) { out.push(t); continue; }
    const lone = [0, 1, 2].find((i) => (s[i] > 0) !== (s[(i + 1) % 3] > 0) && (s[i] > 0) !== (s[(i + 2) % 3] > 0)) ?? 0;
    const a = t[lone], b = t[(lone + 1) % 3], c = t[(lone + 2) % 3], sa = s[lone], sb = s[(lone + 1) % 3], sc = s[(lone + 2) % 3];
    const ab = mix(a, b, sa / (sa - sb)), ac = mix(a, c, sa / (sa - sc));
    out.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
  }
  return out;
}
const centre = (t: Tri) => V().add(t[0].p).add(t[1].p).add(t[2].p).divideScalar(3);

/** the body's surface, relaxed: grooves between muscles fill out, so cloth hangs over them instead of tracing them */
function relaxed(pos: THREE.BufferAttribute, nor: THREE.BufferAttribute, index: ArrayLike<number>, rounds: number) {
  const id = new Map<string, number>(), of: number[] = [], at: THREE.Vector3[] = [], nn: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = V().fromBufferAttribute(pos, i), k = keyOf(p); let w = id.get(k);
    if (w === undefined) { w = at.length; id.set(k, w); at.push(p); nn.push(V()); }
    of.push(w); nn[w].add(V().fromBufferAttribute(nor, i));
  }
  const near: Set<number>[] = at.map(() => new Set());
  for (let i = 0; i < index.length; i += 3) { const a = of[index[i]], b = of[index[i + 1]], c = of[index[i + 2]]; near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
  let now = at.map((p) => p.clone());
  for (let r = 0; r < rounds; r++) now = now.map((p, i) => { const s = V(); for (const j of near[i]) s.add(now[j]); return near[i].size ? p.clone().lerp(s.divideScalar(near[i].size), 0.6) : p; });
  nn.forEach((n) => n.normalize());
  return { of, push: now.map((p, i) => Math.max(0, p.sub(at[i]).dot(nn[i]))), normal: nn };
}

/** `colours` were chosen where each triangle sits on the body, before the cloth was lifted off it, so edges stay straight */
function skinned(tris: Tri[], colours: THREE.Color[]) {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], ji: number[] = [], jw: number[] = [], ix: number[] = [], seen = new Map<string, number>(), smooth = new Map<string, THREE.Vector3>();
  // smooth shading across the whole garment: face normals summed by place
  for (const t of tris) { const f = V().subVectors(t[1].p, t[0].p).cross(V().subVectors(t[2].p, t[0].p)); for (const v of t) { const k = keyOf(v.p); (smooth.get(k) ?? smooth.set(k, V()).get(k)!).add(f); } }
  for (const [n, t] of tris.entries()) {
    const c = colours[n], tag = c.getHexString();
    for (const v of t) {
      const k = keyOf(v.p) + tag; let i = seen.get(k);
      if (i === undefined) { i = pos.length / 3; seen.set(k, i); const n = smooth.get(keyOf(v.p))!.clone().normalize(); pos.push(v.p.x, v.p.y, v.p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); ji.push(...v.j); jw.push(...v.w); }
      ix.push(i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4)); g.setIndex(ix);
  return g;
}

/** the ink line: the same vertices (so it follows any change to them), pushed out along normals that are smooth across seams */
function inkFor(m: THREE.SkinnedMesh) {
  const src = m.geometry, pos = src.getAttribute('position'), nor = src.getAttribute('normal'), sum = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < pos.count; i++) { const k = keyOf(V().fromBufferAttribute(pos, i)); keys.push(k); (sum.get(k) ?? sum.set(k, V()).get(k)!).add(V().fromBufferAttribute(nor, i)); }
  const n = new Float32Array(pos.count * 3); keys.forEach((k, i) => { const v = sum.get(k)!.clone().normalize(); n.set([v.x, v.y, v.z], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('skinIndex', src.getAttribute('skinIndex')); g.setAttribute('skinWeight', src.getAttribute('skinWeight')); g.setIndex(src.getIndex());
  const hull = new THREE.SkinnedMesh(g, characterSkinOutline); hull.userData.outline = true; hull.frustumCulled = false; hull.bind(m.skeleton, m.bindMatrix); m.parent!.add(hull);
}

/** cut the race suit and gloves from the body, and take away the skin they cover */
function raceSuit(body: THREE.SkinnedMesh, o: Required<Pick<UbcOptions, 'suit' | 'trim' | 'accent'>>) {
  const g = body.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute, ji = g.getAttribute('skinIndex'), jw = g.getAttribute('skinWeight'), ix = g.getIndex()!.array;
  const soft = relaxed(pos, nor, ix, 14);
  const points: Pt[] = [];
  for (let i = 0; i < pos.count; i++) points.push({ p: V().fromBufferAttribute(pos, i), n: soft.normal[soft.of[i]].clone(), j: [0, 1, 2, 3].map((k) => ji.getComponent(i, k)), w: [0, 1, 2, 3].map((k) => jw.getComponent(i, k)), f: soft.push[soft.of[i]] });
  const tris: Tri[] = []; for (let i = 0; i < ix.length; i += 3) tris.push([points[ix[i]], points[ix[i + 1]], points[ix[i + 2]]]);

  // where the clothes begin and end (the model stands with its arms straight out, so |x| runs along the arm)
  const neck = (p: THREE.Vector3) => 1.548 - 0.3 * Math.max(-0.02, p.z) - p.y + Math.max(0, Math.abs(p.x) - 0.09) * 2; // the collar line, lower at the throat
  const wrist = (p: THREE.Vector3) => 0.672 - Math.abs(p.x), hem = (p: THREE.Vector3) => p.y - 0.062, boot = (p: THREE.Vector3) => 0.3 - p.y;
  const inSuit = (p: THREE.Vector3) => neck(p) > 0 && wrist(p) > 0 && hem(p) > 0;
  const lines: ((p: THREE.Vector3) => number)[] = [neck, wrist, hem, boot, (p) => neck(p) - 0.028, (p) => wrist(p) - 0.03, (p) => p.y - 1.0, (p) => p.y - 1.045, (p) => p.y - 1.34, (p) => p.y - 1.375,
    (p) => p.y - 1.43, (p) => Math.abs(p.x) - 0.13, (p) => Math.abs(p.x) - 0.012, (p) => Math.abs(p.x) - 0.09, (p) => Math.abs(p.x) - 0.12, (p) => Math.abs(p.x) - 0.235, (p) => p.y - 1.25, (p) => p.y - 1.462, (p) => p.z - 0.085, (p) => p.z + 0.035];
  let cut = tris; for (const d of lines) cut = slice(cut, d);

  const C = { suit: new THREE.Color(o.suit), trim: new THREE.Color(o.trim), accent: new THREE.Color(o.accent), zip: new THREE.Color('#c8ced8') };
  const lift = (t: Tri, by: (v: Pt) => number): Tri => t.map((v) => ({ ...v, p: v.p.clone().addScaledVector(v.n, by(v)) })) as Tri;
  const paint = (c: THREE.Vector3) => {
    const x = Math.abs(c.x), arm = x > 0.235 && c.y > 1.25;
    if (neck(c) < 0.028 && x < 0.12) return C.accent;                     // collar
    if (arm) return wrist(c) < 0.03 ? C.accent : c.y > 1.462 ? C.trim : C.suit;
    if (c.y < 0.3) return C.trim;                                          // boots
    if (c.y > 1.0 && c.y < 1.045) return C.trim;                           // belt
    if (c.y > 1.43) return C.trim;                                         // shoulder yoke
    if (c.y > 1.34 && c.y < 1.375) return C.accent;                        // chest stripe
    if (x < 0.012 && c.z > 0 && c.y > 1.045) return C.zip;
    if (x > 0.13 && c.z < 0.085 && (c.y > 1.045 ? c.y < 1.34 : c.z > -0.035)) return C.trim; // side panels and the outside of the legs
    return C.suit;
  };
  const layer = () => ({ tris: [] as Tri[], colours: [] as THREE.Color[] }), garment = layer(), gloves = layer(), boots = layer(), boot_ = C.trim.clone().multiplyScalar(0.55);
  const add = (to: ReturnType<typeof layer>, t: Tri, colour: THREE.Color) => { to.tris.push(t); to.colours.push(colour); };
  for (const t of cut) {
    const c = centre(t);
    if (neck(c) > 0 && wrist(c) < 0) add(gloves, lift(t, () => 0.0035), C.trim);
    else if (inSuit(c)) {
      if (c.y < 0.3) add(boots, lift(t, () => 0.017), boot_);
      else add(garment, lift(t, (v) => 0.008 + v.f * (v.p.y > 0.93 && Math.abs(v.p.x) < 0.2 ? 1 : 0.4)), paint(c));
    }
  }
  for (const l of [garment, boots, gloves]) {
    const m = new THREE.SkinnedMesh(skinned(l.tris, l.colours), toon({ color: '#ffffff', vertexColors: true, spec: 0, rim: 0.12 })); m.castShadow = true; m.frustumCulled = false; body.parent!.add(m); m.bind(body.skeleton, body.bindMatrix); inkFor(m);
  }
  // skin that is well inside the clothes is taken away, so it can never poke through
  const hidden = (p: THREE.Vector3) => (neck(p) > 0.03 && wrist(p) > 0.03 && hem(p) > 0.02) || (neck(p) > 0 && wrist(p) < -0.01) || p.y < 0.075;
  const keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (![0, 1, 2].every((k) => hidden(points[ix[i + k]].p))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  g.setIndex(keep);
}

/** a shoe's upper: rounded, low and narrower at the toe, taller at the ankle where the boot goes into it */
function shoeGeo() {
  const g = new RoundedBoxGeometry(0.124, 0.1, 0.282, 5, 0.046), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), toe = sm(-0.02, 0.141, z); p.setXYZ(i, x * (1 - 0.12 * toe), y > 0 ? y * (1 - 0.55 * toe) : y * 0.85, z); }
  g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- the face
const EYE_AT = { x: 0.0338, y: 1.6986, z: 0.0659 }, SLIT = 1.6238, CORNER = { x: 0.027, y: 1.624 };

/** which vertices belong together (positions that coincide count as joined) */
function islands(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position'), ix = g.getIndex()!.array, parent: number[] = [], id = new Map<string, number>(), of: number[] = [];
  const root = (a: number): number => (parent[a] === a ? a : (parent[a] = root(parent[a])));
  for (let i = 0; i < pos.count; i++) { const k = keyOf(V().fromBufferAttribute(pos, i)); let w = id.get(k); if (w === undefined) { w = parent.length; parent.push(w); id.set(k, w); } of.push(w); }
  for (let i = 0; i < ix.length; i += 3) { parent[root(of[ix[i]])] = root(of[ix[i + 1]]); parent[root(of[ix[i + 1]])] = root(of[ix[i + 2]]); }
  return of.map(root);
}

/** how the lips and jaw carry a point near the mouth: used by the skin, and by a beard over it */
function mouth(f: FaceParams, x: number, y: number, z: number): [number, number, number] {
  if (z <= 0.02 || y <= 1.53 || y >= SLIT + 0.014) return [x, y, z];
  const x0 = x, y0 = y, s = x > 0 ? 1 : -1, jaw = f.open * 0.2, smile = f.curve, hy = 1.665, hz = 0.012;
  // the jaw: everything below the lips swings down about the hinge by the ears
  if (y0 < SLIT && jaw) {
    const k = (1 - sm(0.018, 0.05, Math.abs(x0))) * sm(1.535, 1.592, y0) * sm(0.03, 0.07, z), a = jaw * k, c = Math.cos(a), sn = Math.sin(a), dy = y - hy, dz = z - hz;
    y = hy + dy * c - dz * sn; z = hz + dy * sn + dz * c;
  }
  // the corners of the mouth: up and out to smile, down to frown, one side more for a smirk
  const d = ((Math.abs(x0) - CORNER.x) ** 2 + (y0 - CORNER.y) ** 2) / 0.0135 ** 2;
  if (d < 4 && z > 0.05) { const w = Math.exp(-d), c = smile + f.smirk * s * 1.6; y += c * 0.0062 * w; x += s * Math.max(0, smile) * 0.0032 * w; z -= Math.abs(c) * 0.0012 * w; }
  if (Math.abs(x0) < 0.014 && z > 0.07) y -= smile * 0.0012 * (1 - Math.abs(x0) / 0.014);
  return [x, y, z];
}

function faceRig(body: THREE.Mesh, brows: THREE.Mesh, eyes: THREE.Mesh, beard: { mesh: THREE.Mesh; rest: Float32Array; toHead: THREE.Matrix4 } | null) {
  const rest = (m: THREE.Mesh) => Float32Array.from((m.geometry.getAttribute('position') as THREE.BufferAttribute).array);
  const B = rest(body), R = rest(brows), E = rest(eyes);
  // the inside of the mouth is dark
  const n = B.length / 3, col = new Float32Array(n * 3).fill(1);
  for (let i = 0; i < n; i++) { const x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2]; if (Math.abs(x) < 0.02 && y > 1.619 && y < 1.6295 && z > 0.05 && z < 0.078) col.set([0.22, 0.08, 0.08], i * 3); }
  body.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // brows and lash lines are separate islands of the same mesh: the high ones are brows
  const isle = islands(brows.geometry), mean = new Map<number, [number, number, number]>();
  isle.forEach((k, i) => { const m = mean.get(k) ?? mean.set(k, [0, 0, 0]).get(k)!; m[0] += R[i * 3]; m[1] += R[i * 3 + 1]; m[2]++; });
  const part = isle.map((k) => { const m = mean.get(k)!; return { brow: m[1] / m[2] > 1.708, side: m[0] > 0 ? 1 : -1 }; });
  /** how far the upper lid comes down at this point, as a share of a full blink */
  const upper = (x: number, y: number, z: number) => {
    const u = (Math.abs(x) - EYE_AT.x) / 0.0195; if (Math.abs(u) >= 1 || z < 0.056 || y < 1.7 || y > 1.714) return 0;
    return (1 - u ** 4) * (1 - sm(1.7045, 1.714, y));
  };
  const lower = (x: number, y: number, z: number) => {
    const u = (Math.abs(x) - EYE_AT.x) / 0.0195; if (Math.abs(u) >= 1 || z < 0.056 || y > 1.6945 || y < 1.678) return 0;
    return (1 - u ** 4) * sm(1.678, 1.691, y);
  };
  const set = (m: THREE.Mesh, i: number, x: number, y: number, z: number) => (m.geometry.getAttribute('position') as THREE.BufferAttribute).setXYZ(i, x, y, z);
  const done = (m: THREE.Mesh) => ((m.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true);
  let was = '';
  return (f: FaceParams, blink: number) => {
    const key = [f.brow, f.lift, f.asym, f.lid, f.curve, f.smirk, f.open, f.gazeX, f.gazeY, blink].map((v) => v.toFixed(3)).join();
    if (key === was) return; was = key;
    // lids: 1 is relaxed, lower is narrowed, higher is wide
    const down = clamp((1 - f.lid) * 0.0085 + blink * 0.0112, -0.0024, 0.0112), up = Math.max(0, f.curve) * 0.0022 + Math.max(0, 0.75 - f.lid) * 0.003;
    for (let i = 0; i < n; i++) {
      let x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2];
      if (z > 0.02 && y > 1.55 && y < 1.72) {
        const u = upper(x, y, z), l = lower(x, y, z); if (u) { y -= down * u; z += 0.0016 * u * clamp(down / 0.01, 0, 1); } if (l) { y += up * l; z += 0.0004 * l; }
        [x, y, z] = mouth(f, x, y, z);
      }
      set(body, i, x, y, z);
    }
    done(body);
    for (let i = 0; i < part.length; i++) {
      const p = part[i]; let x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2];
      if (p.brow) {
        const cx = p.side * 0.035, a = f.brow * 0.62 * p.side, c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - 1.7175;
        x = cx + dx * c - dy * s; y = 1.7175 + dx * s + dy * c + f.lift * 0.34 + (p.side > 0 ? f.asym : -f.asym * 0.35) * 0.3; z += 0.0012 + Math.abs(a) * 0.002;
      } else { const u = (Math.abs(x) - EYE_AT.x) / 0.0195, k = Math.max(0, 1 - Math.min(1, u * u * u * u)); if (y > 1.6975) { y -= down * k; z += 0.0016 * k * clamp(down / 0.01, 0, 1); } else y += up * k; }
      set(brows, i, x, y, z);
    }
    done(brows);
    const yaw = f.gazeX * 0.3, pitch = -f.gazeY * 0.22, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0)), v = V();
    for (let i = 0; i < E.length / 3; i++) {
      const c = V(E[i * 3] > 0 ? EYE_AT.x : -EYE_AT.x, EYE_AT.y, EYE_AT.z); v.set(E[i * 3], E[i * 3 + 1], E[i * 3 + 2]).sub(c).applyQuaternion(q).add(c); set(eyes, i, v.x, v.y, v.z);
    }
    done(eyes);
    if (beard) {
      const v = V(), P = beard.rest;
      for (let i = 0; i < P.length / 3; i++) { v.set(...mouth(f, P[i * 3], P[i * 3 + 1], P[i * 3 + 2])).applyMatrix4(beard.toHead); set(beard.mesh, i, v.x, v.y, v.z); }
      done(beard.mesh);
    }
  };
}

// ---------------------------------------------------------------- the person
export interface UbcPose { t: number; speed: number; phase: number; face: FaceParams; blink: number; look?: THREE.Vector3 | null }

export function createUbc(pack: Pack, o: UbcOptions = {}) {
  const opt = { skin: 'light' as const, hair: 'Parted' as const, hairColour: '#3a2a20', beard: false, suit: '#2f5f9a', trim: '#1c2130', accent: '#ffb21e', ...o };
  const group = cloneSkinned(pack.scene) as THREE.Group, meshes = new Map<string, THREE.Mesh>();
  group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { meshes.set(m.name, m); m.geometry = m.geometry.clone(); m.frustumCulled = false; m.castShadow = true; } });
  const body = meshes.get('body') as THREE.SkinnedMesh, brows = meshes.get('brows') as THREE.SkinnedMesh, eyes = meshes.get('eyes') as THREE.SkinnedMesh;
  const hairMat = toon({ color: new THREE.Color(opt.hairColour).multiplyScalar(1.7), map: pack.tex.hair, spec: 0, rim: 0 });
  body.material = toon({ color: opt.skin === 'dark' ? new THREE.Color(0.66, 0.6, 0.58) : new THREE.Color(1.16, 1.14, 1.13), map: opt.skin === 'dark' ? pack.tex.dark : pack.tex.light, vertexColors: true, spec: 0, rim: 0.05 });
  eyes.material = toon({ color: '#ffffff', map: pack.tex.eye, spec: 0.25, rim: 0 }); brows.material = hairMat; eyes.castShadow = false; brows.castShadow = false;

  group.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Object3D>(), bindQ = new Map<THREE.Object3D, THREE.Quaternion>(), bindP = new Map<THREE.Object3D, THREE.Vector3>();
  for (const b of body.skeleton.bones) { bones.set(b.name, b); bindQ.set(b, b.getWorldQuaternion(new THREE.Quaternion())); bindP.set(b, b.getWorldPosition(V())); }
  const bone = (n: string) => bones.get(n)!;
  const head = bone('Head');

  // hair and beard hang on the head bone
  const toHead = head.matrixWorld.clone().invert();
  let beard: { mesh: THREE.Mesh; rest: Float32Array; toHead: THREE.Matrix4 } | null = null;
  const hang = (name: string) => {
    const m = meshes.get(name)!; m.material = hairMat; const g = m.geometry; if (name === 'Hair_Beard') beard = { mesh: m, rest: Float32Array.from((g.getAttribute('position') as THREE.BufferAttribute).array), toHead }; g.applyMatrix4(toHead); head.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    const hull = new THREE.Mesh(g, characterOutline); hull.userData.outline = true; m.add(hull);
  };
  for (const n of [...Object.values(UBC_HAIR), 'Hair_Beard']) { const m = meshes.get(n)!; if (n === UBC_HAIR[opt.hair] || (n === 'Hair_Beard' && opt.beard)) hang(n); else m.removeFromParent(); }

  raceSuit(body, opt); inkFor(body);
  // shoes: a soft last on each foot bone, so no toes show
  const shoeM = toon({ color: new THREE.Color(opt.trim).multiplyScalar(0.55), spec: 0 }), soleM = toon({ color: '#3a3f4e', spec: 0 });
  for (const s of ['l', 'r']) {
    const foot = bone(`foot_${s}`), x = bindP.get(foot)!.x, inv = foot.matrixWorld.clone().invert();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, z: number) => { g.translate(x, y, z); g.applyMatrix4(inv); const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; foot.add(mesh); const hull = new THREE.Mesh(g, characterOutline); hull.userData.outline = true; mesh.add(hull); };
    add(shoeGeo(), shoeM, 0.05, -0.012); add(shoeGeo().scale(1.04, 0.22, 1.02), soleM, 0.011, -0.012);
  }
  const face = faceRig(body, brows, eyes, beard);

  // ---- posing: every bone is turned in the figure's own space, parents first
  const world = new Map<THREE.Object3D, THREE.Quaternion>();
  const parentQ = (b: THREE.Object3D) => world.get(b.parent!) ?? bindQ.get(b.parent!) ?? b.parent!.getWorldQuaternion(new THREE.Quaternion()).premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert());
  const turn = (b: THREE.Object3D, q: THREE.Quaternion) => { world.set(b, q); b.quaternion.copy(parentQ(b).clone().invert().multiply(q)); };
  const by = (name: string, r: THREE.Quaternion) => turn(bone(name), r.clone().multiply(bindQ.get(bone(name))!));
  const toward = (name: string, child: string, dir: THREE.Vector3) => { const b = bone(name), from = bindP.get(bone(child))!.clone().sub(bindP.get(b)!).normalize(); by(name, new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize())); };
  const E = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  const local = (p: THREE.Vector3) => group.worldToLocal(p);
  const len = (a: string, b: string) => bindP.get(bone(a))!.distanceTo(bindP.get(bone(b))!);
  const THIGH = len('thigh_l', 'calf_l'), SHIN = len('calf_l', 'foot_l'), ANKLE = bindP.get(bone('foot_l'))!.y, RISE = bindP.get(bone('pelvis'))!.y - STAND_HIP;
  const fingers = body.skeleton.bones.filter((b) => /^(index|middle|ring|pinky)_0[123]_[lr]$|^thumb_0[23]_[lr]$/.test(b.name));
  const pelvis = bone('pelvis'), pelvisZ = bindP.get(pelvis)!.z;
  let headNow = { yaw: 0, pitch: 0 };

  let mixer: THREE.AnimationMixer | null = null, playing: THREE.AnimationClip | null = null, headWas: THREE.Quaternion | null = null;
  /** play one of the ready-made animations instead of the game's own walk; the face still does as it is told */
  function play(clip: THREE.AnimationClip, dt: number, f: FaceParams, blink: number) {
    mixer ??= new THREE.AnimationMixer(group);
    if (playing !== clip) { rest(); playing = clip; mixer.clipAction(clip).reset().play(); }
    if (headWas) head.quaternion.copy(headWas);
    mixer.update(dt); headWas = head.quaternion.clone(); head.quaternion.multiply(E(f.pitch, f.yaw, f.roll));
    face(f, blink); group.updateMatrixWorld(true);
  }
  function rest() { if (headWas) head.quaternion.copy(headWas); headWas = null; mixer?.stopAllAction(); playing = null; }
  function pose(f: UbcPose) {
    if (playing) rest();
    const bw = walkBlend(f.speed), W = walkPose(f.phase / TAU, f.speed), I = idlePose(f.t, 3), m = (a: number, b: number) => a + (b - a) * bw;
    const P = { x: m(I.pelvis.x, W.pelvis.x), y: m(I.pelvis.y, W.pelvis.y), yaw: m(I.pelvis.yaw, W.pelvis.yaw), roll: m(I.pelvis.roll, W.pelvis.roll) };
    const chestYaw = m(I.spineYaw, W.spineYaw), chestRoll = m(I.spineRoll, W.spineRoll), lean = W.lean * bw, breathe = Math.sin(f.t * 1.7) * 0.008;
    world.clear();
    const at = V(P.x, P.y + RISE, pelvisZ).applyMatrix4(group.matrixWorld); pelvis.position.copy(pelvis.parent!.worldToLocal(at));
    by('pelvis', E(0, P.yaw, P.roll));
    for (let i = 1; i <= 3; i++) by(`spine_0${i}`, E(lean * (i / 3) + (i > 1 ? breathe : 0), P.yaw + (chestYaw - P.yaw) * (i / 3), P.roll + (chestRoll - P.roll) * (i / 3)));
    const chest = E(lean, chestYaw, chestRoll);
    by('neck_01', E(lean * 0.6 + f.face.pitch * 0.4, chestYaw * 0.6 + f.face.yaw * 0.4, f.face.roll * 0.4));
    let ty = 0, tp = 0;
    group.updateMatrixWorld(true);
    if (f.look) { const eye = local(head.getWorldPosition(V())), to = local(f.look.clone()).sub(eye); ty = clamp(Math.atan2(to.x, to.z), -0.9, 0.9); tp = clamp(-Math.atan2(to.y - 0.09, Math.hypot(to.x, to.z)), -0.4, 0.4); }
    headNow = { yaw: ty, pitch: tp };
    by('Head', E(headNow.pitch + f.face.pitch + W.head.pitch * bw, headNow.yaw + f.face.yaw + W.head.yaw * bw, f.face.roll + W.head.roll * bw));
    group.updateMatrixWorld(true);
    for (const [s, k] of [['l', 1], ['r', -1]] as const) {
      // legs: the walk's own ankle positions, reached with his bones
      const i = k > 0 ? 1 : 0, q = W.feet[i], hip = local(bone(`thigh_${s}`).getWorldPosition(V()));
      const target = V(m(k * 0.11, q.x + k * 0.006), ANKLE + m(0, q.y - ANKLE_Y), m(ANKLE_Z, q.z) + pelvisZ), r = ik(hip, target, THIGH, SHIN, V(k * 0.1, 0.1, 1));
      toward(`thigh_${s}`, `calf_${s}`, r.mid.clone().sub(hip)); toward(`calf_${s}`, `foot_${s}`, r.end.clone().sub(r.mid));
      const tip = m(0, q.pitch); by(`foot_${s}`, E(-tip, m(k * 0.12, q.yaw), 0)); by(`ball_${s}`, E(-Math.max(0, tip), m(k * 0.12, q.yaw), 0));
      // arms: hanging a little clear of the body, swinging against the legs
      const a = W.arms[i], flex = a.flex * bw, elbow = m(0.12, a.elbow);
      world.set(bone(`clavicle_${s}`), chest.clone().multiply(bindQ.get(bone(`clavicle_${s}`))!)); bone(`clavicle_${s}`).quaternion.copy(parentQ(bone(`clavicle_${s}`)).clone().invert().multiply(world.get(bone(`clavicle_${s}`))!));
      toward(`upperarm_${s}`, `lowerarm_${s}`, V(k * 0.2, -Math.cos(flex), Math.sin(flex) - 0.02).applyQuaternion(chest));
      toward(`lowerarm_${s}`, `hand_${s}`, V(k * 0.1, -Math.cos(flex + elbow), Math.sin(flex + elbow)).applyQuaternion(chest));
      const hand = bone(`hand_${s}`); hand.quaternion.copy(bindQ.get(hand.parent!)!.clone().invert().multiply(bindQ.get(hand)!)); world.set(hand, parentQ(hand).clone().multiply(hand.quaternion));
    }
    // loose fingers
    for (const b of fingers) { const k = b.name.endsWith('_l') ? 1 : -1, p = bindQ.get(b.parent!)!, curl = E(0, 0, -k * (b.name.startsWith('thumb') ? 0.12 : 0.3)); b.quaternion.copy(p.clone().invert().multiply(curl).multiply(bindQ.get(b)!)); }
    face(f.face, f.blink);
    group.updateMatrixWorld(true);
  }
  return {
    group, pose, play,
    /** where his face is, for a camera */
    headAt: (to: THREE.Vector3) => head.getWorldPosition(to).add(V(0, 0.085, 0.02)),
    dispose() { group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); },
  };
}
export type Ubc = ReturnType<typeof createUbc>;

