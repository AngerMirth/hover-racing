/**
 * A trial of the Quaternius "Universal Base Characters", man and woman (CC0; assets/models, packed by scripts/ubc-pack.py).
 * The body keeps its own skeleton. Clothes are cut from the body itself, so they bend with it. The walk is the game's own (gait.ts) laid
 * onto the bones. The free model has no face controls, so lids, brows, lips, jaw and eyes are moved here.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, characterOutline, characterSkinOutline, characterClothOutline } from './toon.ts';
import { armWish, type Landmarks } from './armpose.ts';
import type { HairPart } from './hairstyles.ts';
import { TAU, advancePhase, blend as walkBlend, hipJoint, idlePose, stride, walkPose } from './gait.ts';
import { ANKLE_Y, ANKLE_Z, STAND_HIP, ik } from './pose.ts';
import type { FaceParams } from './expression.ts';

export { advancePhase, stride };
export type Who = 'male' | 'female';
export interface Pack { who: Who; scene: THREE.Group; tex: Record<'light' | 'dark' | 'eye' | 'hair' | 'hair2', THREE.Texture> }
const loading = new Map<Who, Promise<Pack>>(), moving = new Map<Who, Promise<THREE.AnimationClip[]>>();
export function loadPack(who: Who = 'male', base = 'models/'): Promise<Pack> {
  let p = loading.get(who);
  if (!p) loading.set(who, p = (async () => {
    const images = new THREE.TextureLoader();
    const one = async (f: string) => { const t = await images.loadAsync(`${base}${f}.webp`); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const [gltf, light, dark, eye, hair, hair2] = await Promise.all([new GLTFLoader().loadAsync(`${base}${who}.glb`), one(`${who}-skin-light`), one(`${who}-skin-dark`), one('eye'), one('hair'), one('hair2')]);
    return { who, scene: gltf.scene as THREE.Group, tex: { light, dark, eye, hair, hair2 } };
  })().catch((e) => { loading.delete(who); throw e; }));
  return p;
}
/** Quaternius' ready-made animations (CC0; packed by scripts/ual-pack.py), made for the same skeleton and fitted to each body */
export function loadMoves(who: Who = 'male', base = 'models/'): Promise<THREE.AnimationClip[]> {
  let p = moving.get(who);
  if (!p) moving.set(who, p = new GLTFLoader().loadAsync(`${base}${who === 'male' ? 'moves' : 'moves-female'}.glb`).then((g) => g.animations).catch((e) => { moving.delete(who); throw e; }));
  return p;
}

export const UBC_HAIR = { Parted: 'Hair_SimpleParted', Buzzed: 'Hair_Buzzed', Long: 'Hair_Long', Buns: 'Hair_Buns' } as const;
export interface UbcOptions {
  skin?: 'light' | 'dark'; hair?: keyof typeof UBC_HAIR; hairColour?: string; beard?: boolean;
  outfit?: 'suit' | 'casual' | 'custom'; suit?: string; trim?: string; accent?: string; top?: string; bottom?: string; shoes?: string;
  /** the game's own characters (avatar.ts) dress the body themselves, before the face is rigged on it */
  custom?: Custom;
}
export interface Custom {
  /** true: none of the pack's hair styles */
  bald?: boolean;
  /** hair made for this person from the pack's models, given where they sit on the standing body */
  hair?(pick: (name: string) => THREE.BufferGeometry): HairPart[];
  skin?: THREE.Color; eyes?: THREE.Texture; hairScale?: number;
  dress(body: THREE.SkinnedMesh, at: (bone: string) => THREE.Vector3, marks: { slit: number; corner: number; ey: number }): void;
  /** reshape the beard before it is fixed to the head */
  beard?(geo: THREE.BufferGeometry, marks: { slit: number; corner: number }): void;
}
/** what a pose rig elsewhere (figure.ts) has worked out, for this body to copy, all in the figure's own space */
export interface Follow {
  pelvis: { x: number; y: number; yaw: number; roll: number }; torso: { p: THREE.Vector3; q: THREE.Quaternion }; head: THREE.Quaternion;
  /** index 0 is the figure's right (x < 0), 1 its left */
  legs: { hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; foot: THREE.Quaternion }[];
  /** shoulder, elbow and wrist as solved there; `kind` is what the arm is doing (armpose.ts) */
  arms: { shoulder: THREE.Vector3; elbow: THREE.Vector3; wrist: THREE.Vector3; kind: string; grip: boolean }[];
  /** seconds, and seconds since the last frame (0 = take the pose at once) */
  t: number; dt: number; /** shoulders raised in a shrug */ lift: number;
}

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
export function relaxed(pos: THREE.BufferAttribute, nor: THREE.BufferAttribute, index: ArrayLike<number>, rounds: number) {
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
      if (i === undefined) { i = pos.length / 3; seen.set(k, i); const n = smooth.get(keyOf(v.p))!.clone().normalize().lerp(v.n, 0.7).normalize() /* mostly the relaxed body's: cloth shades smoothly, not muscle by muscle */; pos.push(v.p.x, v.p.y, v.p.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); ji.push(...v.j); jw.push(...v.w); }
      ix.push(i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4)); g.setIndex(ix);
  return g;
}

/** the ink line: the same vertices (so it follows any change to them), pushed out along normals that are smooth across seams */
export function inkFor(m: THREE.SkinnedMesh, leave?: (p: THREE.Vector3) => boolean, ink: THREE.Material = characterSkinOutline) {
  const src = m.geometry, pos = src.getAttribute('position'), nor = src.getAttribute('normal'), sum = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < pos.count; i++) { const k = keyOf(V().fromBufferAttribute(pos, i)); keys.push(k); (sum.get(k) ?? sum.set(k, V()).get(k)!).add(V().fromBufferAttribute(nor, i)); }
  const n = new Float32Array(pos.count * 3); keys.forEach((k, i) => { const v = sum.get(k)!.clone().normalize(); n.set([v.x, v.y, v.z], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('skinIndex', src.getAttribute('skinIndex')); g.setAttribute('skinWeight', src.getAttribute('skinWeight')); g.setIndex(src.getIndex());
  if (leave) { // no ink where asked: the hull's inner side would show as black seams inside an open mouth
    const ix = src.getIndex()!.array, keep: number[] = [];
    for (let i = 0; i < ix.length; i += 3) if (![0, 1, 2].some((k) => leave(V().fromBufferAttribute(pos, ix[i + k])))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
    g.setIndex(keep);
  }
  const hull = new THREE.SkinnedMesh(g, ink); hull.userData.outline = true; hull.frustumCulled = false; hull.bind(m.skeleton, m.bindMatrix); m.parent!.add(hull);
}

type Joints = (name: string) => THREE.Vector3;
type Dress = Required<Pick<UbcOptions, 'outfit' | 'suit' | 'trim' | 'accent' | 'top' | 'bottom' | 'shoes'>>;

/**
 * Cut clothes from the body and take away the skin they cover. Every edge is measured from the skeleton, so the same pattern fits
 * either body (the model stands with its arms straight out, so |x| runs along the arm).
 */
function dress(body: THREE.SkinnedMesh, o: Dress, at: Joints) {
  const g = body.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute, ji = g.getAttribute('skinIndex'), jw = g.getAttribute('skinWeight'), ix = g.getIndex()!.array;
  const soft = relaxed(pos, nor, ix, 14);
  const points: Pt[] = [];
  for (let i = 0; i < pos.count; i++) points.push({ p: V().fromBufferAttribute(pos, i), n: soft.normal[soft.of[i]].clone(), j: [0, 1, 2, 3].map((k) => ji.getComponent(i, k)), w: [0, 1, 2, 3].map((k) => jw.getComponent(i, k)), f: soft.push[soft.of[i]] });
  const tris: Tri[] = []; for (let i = 0; i < ix.length; i += 3) tris.push([points[ix[i]], points[ix[i + 1]], points[ix[i + 2]]]);

  const neckY = at('neck_01').y, armX = Math.abs(at('upperarm_l').x), armY = at('upperarm_l').y, elbowX = Math.abs(at('lowerarm_l').x), handX = Math.abs(at('hand_l').x), hipY = at('pelvis').y, chestY = at('spine_03').y;
  const foot = at('foot_l'), knee = at('calf_l'), narrow = 1 - armX / 0.212; // how much narrower than his shoulders
  const casual = o.outfit === 'casual', neckX = 0.09 - narrow * 0.05;
  const neck = (p: THREE.Vector3) => neckY + 0.028 - 0.3 * Math.max(-0.02, p.z) - p.y + Math.max(0, Math.abs(p.x) - neckX) * 2; // the collar line, lower at the throat
  const wrist = (p: THREE.Vector3) => handX - 0.034 - Math.abs(p.x), hem = (p: THREE.Vector3) => p.y - (foot.y - 0.024), boot = (p: THREE.Vector3) => 0.3 - p.y;
  const sleeve = armX + 0.55 * (elbowX - armX), teeHem = hipY + 0.03, cuff = foot.y - 0.004;
  // Colour panels follow seams, never the body's curves: the side seam is one straight line from armpit to ankle, and a panel along it
  // has its own even width whatever is underneath.
  const armZ = at('upperarm_l').z, legX = Math.abs(at('thigh_l').x), underarm = armY - 0.085, belt = hipY + 0.051, beltTop = hipY + 0.096;
  /** the middle of the leg, front to back, at a height */
  const midLeg = (h: number) => { let a = 1, b = -1; for (const v of points) if (Math.abs(v.p.y - h) < 0.025 && v.p.x > 0.03 && v.p.x < 0.25) { a = Math.min(a, v.p.z); b = Math.max(b, v.p.z); } return (a + b) / 2; };
  const seam: [height: number, z: number, half: number][] = [[0.16, midLeg(0.16), 0.024], [0.31, midLeg(0.31), 0.03], [knee.y, midLeg(knee.y), 0.034], [hipY - 0.03, -0.028, 0.048], [beltTop, -0.017, 0.034], [underarm, -0.008, 0.052]];
  const along = (h: number, k: 1 | 2) => { let i = 0; while (i < seam.length - 2 && h > seam[i + 1][0]) i++; const a = seam[i], b = seam[i + 1]; return a[k] + (b[k] - a[k]) * clamp((h - a[0]) / (b[0] - a[0]), 0, 1); };
  const off = (p: THREE.Vector3) => p.z - along(p.y, 1); // how far forward of the side seam
  const y = (v: number) => (p: THREE.Vector3) => p.y - v, x = (v: number) => (p: THREE.Vector3) => Math.abs(p.x) - v;
  const lines: ((p: THREE.Vector3) => number)[] = casual
    ? [neck, (p) => neck(p) - 0.018, x(sleeve), x(sleeve - 0.016), y(teeHem), y(teeHem - 0.035), y(teeHem + 0.028), y(cuff), y(armY - 0.2)]
    : [...seam.map((q) => y(q[0])), off, (p) => off(p) - along(p.y, 2), (p) => off(p) + along(p.y, 2), neck, wrist, hem, boot, (p) => neck(p) - 0.028, (p) => wrist(p) - 0.03, y(belt), y(beltTop), y(hipY), y(hipY - 0.03), y(beltTop + 0.055),
      y(chestY + 0.029), y(chestY + 0.064), y(neckY - 0.09), y(armY), x(0.009), x(0.09), x(legX), x(0.12), x(armX + 0.023), y(armY - 0.2), x(armX - 0.085), x(armX - 0.008),
      (p) => p.z - (armZ + 0.032), (p) => p.z - (armZ - 0.032), (p) => p.z - (armZ + 0.017), (p) => p.z - (armZ - 0.019)];
  // the collar line bends at the middle, at the sides of the neck and behind it: cut there first, so that each piece is crossed by a straight
  // line and no sliver ends up on the wrong side of it (that showed as a ragged collar)
  let cut = tris; for (const d of [(p: THREE.Vector3) => p.x, x(neckX), (p: THREE.Vector3) => p.z + 0.02, ...lines]) cut = slice(cut, d);

  // how cloth hangs rather than clings: straight trouser legs, and a shirt front that falls from the chest
  let bustZ = 0, bustY = chestY;
  for (const v of points) if (Math.abs(v.p.x) < 0.12 && Math.abs(v.p.y - chestY) < 0.1 && v.p.z > bustZ) { bustZ = v.p.z; bustY = v.p.y; }
  const hang = (p: THREE.Vector3) => {
    if (p.y < knee.y && p.y > cuff - 0.03) {
      const k = clamp((p.y - cuff) / (knee.y - cuff), 0, 1), cx = Math.sign(p.x) * Math.abs(foot.x), cz = foot.z + (knee.z - foot.z) * k, dx = p.x - cx, dz = p.z - cz, r = Math.hypot(dx, dz), R = (0.068 + 0.002 * k) * (1 - narrow * 0.3);
      if (r < R && r > 1e-4) { p.x = cx + dx * R / r; p.z = cz + dz * R / r; }
    } else if (p.y > teeHem - 0.01 && p.y < bustY + 0.1 && p.z > 0 && Math.abs(p.x) < 0.13) {
      const to = bustZ - 0.014 * (p.x / 0.1) ** 2 - (p.y < bustY ? (bustY - p.y) * 0.26 : (p.y - bustY) * 0.7); if (to > p.z) p.z = to;
    }
    return p;
  };

  const C = { suit: new THREE.Color(o.suit), trim: new THREE.Color(o.trim), accent: new THREE.Color(o.accent), zip: new THREE.Color('#c8ced8'), top: new THREE.Color(o.top), band: new THREE.Color(o.top).multiplyScalar(0.7), bottom: new THREE.Color(o.bottom), belt: new THREE.Color('#2a2320') };
  const lift = (t: Tri, by: (v: Pt) => number, then?: (p: THREE.Vector3) => THREE.Vector3): Tri => t.map((v) => { const p = v.p.clone().addScaledVector(v.n, by(v)); return { ...v, p: then ? then(p) : p }; }) as Tri;
  /** a pull strap along the top of the shoulder */
  const epaulette = (c: THREE.Vector3) => { const ax = Math.abs(c.x); return ax > armX - 0.085 && ax < armX - 0.008 && c.y > armY && c.z > armZ - 0.019 && c.z < armZ + 0.017; };
  const paint = (c: THREE.Vector3) => {
    const ax = Math.abs(c.x), arm = ax > armX + 0.023 && c.y > armY - 0.2;
    if (c.y > belt && c.y < beltTop && !arm) return C.trim;                // belt, closing over the zip
    if (ax < 0.009 && off(c) > 0 && c.y > hipY && !arm) return C.zip; // one zip from the collar down
    if (neck(c) < 0.028 && ax < 0.12) return C.accent;                     // collar
    if (epaulette(c)) return C.accent;
    if (arm) return wrist(c) < 0.03 ? C.accent : c.y < armY && c.z > armZ - 0.032 && c.z < armZ + 0.032 ? C.trim : C.suit; // cuff; stretch panel under the arm
    if (c.y < 0.3) return C.trim;                                          // boots
    if (c.y > neckY - 0.09) return C.trim;                                 // shoulder yoke
    if (c.y > chestY + 0.029 && c.y < chestY + 0.064) return C.accent;     // chest stripe
    if (c.y < underarm && ax > (c.y < hipY - 0.03 ? legX : 0.09) && Math.abs(off(c)) < along(c.y, 2)) return C.trim; // side panel
    if (c.y > beltTop && c.y < beltTop + 0.055 && off(c) < 0) return C.trim; // stretch panel across the lower back
    return C.suit;
  };
  /** a loose one-piece falls from the chest to the belt instead of following every hollow */
  const falls = (p: THREE.Vector3) => {
    if (p.y > beltTop && p.y < bustY + 0.1 && p.z > 0 && Math.abs(p.x) < 0.13) {
      const to = bustZ - 0.014 * (p.x / 0.1) ** 2 - (p.y < bustY ? (bustY - p.y) * 0.3 : (p.y - bustY) * 0.7);
      if (to > p.z) p.z += (to - p.z) * 0.85 * sm(beltTop, beltTop + 0.09, p.y) * sm(0.035, 0.085, p.z); // (the side of the body, and its seam, stay put)
    }
    return p;
  };
  const layer = () => ({ tris: [] as Tri[], colours: [] as THREE.Color[] }), a = layer(), b = layer(), c_ = layer(), boot_ = C.trim.clone().multiplyScalar(0.55);
  const add = (to: ReturnType<typeof layer>, t: Tri, colour: THREE.Color) => { to.tris.push(t); to.colours.push(colour); };
  const torso = (v: Pt) => (v.p.y > hipY - 0.02 && Math.abs(v.p.x) < 0.2 ? 1 : 0.4);
  for (const t of cut) {
    const c = centre(t);
    if (casual) {
      const ax = Math.abs(c.x);
      if (neck(c) > 0 && c.y > teeHem && ax < sleeve) add(a, lift(t, (v) => 0.004 + (0.0075 + v.f * torso(v)) * sm(0, 0.04, neck(v.p)) + Math.max(0, 1 - (sleeve - Math.abs(v.p.x)) / 0.03) * (v.p.y > armY - 0.1 ? 0.004 : 0), hang), neck(c) < 0.018 || (sleeve - ax < 0.016 && c.y > armY - 0.2) ? C.band : C.top);
      if (c.y <= teeHem + 0.028 && c.y > cuff && ax < 0.3) add(b, lift(t, (v) => 0.008 + v.f * torso(v), hang), c.y > teeHem - 0.035 ? C.belt : C.bottom);
    } else if (neck(c) > 0 && wrist(c) < 0) add(c_, lift(t, () => 0.0035), C.trim);
    else if (neck(c) > 0 && wrist(c) > 0 && hem(c) > 0) {
      if (c.y < 0.3) add(b, lift(t, () => 0.017), boot_);
      // some room in it everywhere but at the belt, which draws it in
      else add(a, lift(t, (v) => 0.008 + 0.006 * (v.p.y > belt - 0.04 && v.p.y < beltTop + 0.04 ? Math.min(1, Math.abs(v.p.y - (belt + beltTop) / 2) / 0.06) : 1) * sm(0, 0.05, neck(v.p)) * sm(0, 0.05, wrist(v.p)) + v.f * torso(v), falls), paint(c));
    }
  }
  for (const l of [a, b, c_]) {
    if (!l.tris.length) continue;
    const m = new THREE.SkinnedMesh(skinned(l.tris, l.colours), toon({ color: '#ffffff', vertexColors: true, spec: 0, person: true })); m.castShadow = true; m.frustumCulled = false; body.parent!.add(m); m.bind(body.skeleton, body.bindMatrix); inkFor(m, undefined, characterClothOutline);
  }
  // skin that is well inside the clothes is taken away, so it can never poke through
  const hidden = casual
    ? (p: THREE.Vector3) => (neck(p) > 0.03 && Math.abs(p.x) < sleeve - 0.025 && p.y > cuff + 0.02) || p.y < 0.075
    : (p: THREE.Vector3) => (neck(p) > 0.03 && wrist(p) > 0.03 && hem(p) > 0.02) || (neck(p) > 0 && wrist(p) < -0.01) || p.y < 0.075;
  const keep: number[] = []; for (let i = 0; i < ix.length; i += 3) if (![0, 1, 2].every((k) => hidden(points[ix[i + k]].p))) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  g.setIndex(keep);
}

/**
 * The free model ties the chin and jaw partly to the neck, so they lag when the head turns. Everything above the jaw line is given
 * wholly to the head, with a soft join under it.
 */
function jawToHead(body: THREE.SkinnedMesh, slit: number) {
  const g = body.geometry, pos = g.getAttribute('position'), ji = g.getAttribute('skinIndex'), jw = g.getAttribute('skinWeight');
  const names = body.skeleton.bones.map((b) => b.name), head = names.indexOf('Head'), neck = names.indexOf('neck_01');
  const line = (z: number) => slit + (z >= 0.07 ? -0.05 : z >= 0.02 ? -0.025 - (z - 0.02) * 0.5 : z >= -0.04 ? 0.015 - (z + 0.04) * (0.04 / 0.06) : 0.015);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), l = line(pos.getZ(i)); if (y < l - 0.018 || y > slit + 0.3) continue;
    const k = sm(l - 0.018, l + 0.018, y), j = [0, 1, 2, 3].map((c) => ji.getComponent(i, c)), w = [0, 1, 2, 3].map((c) => jw.getComponent(i, c));
    let h = j.findIndex((v, c) => v === head && w[c] > 0); if (h < 0) h = w.indexOf(0); if (h < 0) continue;
    j[h] = head; let moved = 0;
    for (let c = 0; c < 4; c++) if (j[c] === neck) { moved += w[c] * k; w[c] *= 1 - k; }
    w[h] += moved;
    for (let c = 0; c < 4; c++) { ji.setComponent(i, c, j[c]); jw.setComponent(i, c, w[c]); }
  }
  ji.needsUpdate = jw.needsUpdate = true;
}
function allToHead(m: THREE.SkinnedMesh) {
  const ji = m.geometry.getAttribute('skinIndex'), jw = m.geometry.getAttribute('skinWeight'), head = m.skeleton.bones.findIndex((b) => b.name === 'Head');
  for (let i = 0; i < ji.count; i++) { ji.setXYZW(i, head, 0, 0, 0); jw.setXYZW(i, 1, 0, 0, 0); }
  ji.needsUpdate = jw.needsUpdate = true;
}

/** a shoe's upper: rounded, low and narrower at the toe, taller at the ankle where the boot goes into it */
export function shoeGeo() {
  const g = new RoundedBoxGeometry(0.124, 0.1, 0.282, 5, 0.046), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), toe = sm(-0.02, 0.141, z); p.setXYZ(i, x * (1 - 0.12 * toe), y > 0 ? y * (1 - 0.55 * toe) : y * 0.85, z); }
  g.computeVertexNormals(); return g;
}

// ---------------------------------------------------------------- the face
/** where the eyes and the line of the mouth are on each body */
interface Marks { ex: number; ey: number; ez: number; size: number; slit: number; seam: number; corner: number; teeth: number /* how far forward the front teeth stand */; dip: number /* how far the line between the lips drops towards the corners */; dark: [number, number, number] /* the inside of the mouth: below and above that line, and no further forward than */ }
const MARKS: Record<Who, Marks> = { male: { ex: 0.0338, ey: 1.6986, ez: 0.0659, size: 1, slit: 1.62395, seam: 1.62395, corner: 0.027, teeth: 0.079, dip: 0, dark: [0.005, 0.0058, 0.078] }, female: { ex: 0.0345, ey: 1.656, ez: 0.0591, size: 1.1, slit: 1.5842, seam: 1.58235, corner: 0.0235, teeth: 0.0755, dip: 0.0009, dark: [0.0019, 0.0019, 0.074] } };

/** which vertices belong together (positions that coincide count as joined) */
function islands(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position'), ix = g.getIndex()!.array, parent: number[] = [], id = new Map<string, number>(), of: number[] = [];
  const root = (a: number): number => (parent[a] === a ? a : (parent[a] = root(parent[a])));
  for (let i = 0; i < pos.count; i++) { const k = keyOf(V().fromBufferAttribute(pos, i)); let w = id.get(k); if (w === undefined) { w = parent.length; parent.push(w); id.set(k, w); } of.push(w); }
  for (let i = 0; i < ix.length; i += 3) { parent[root(of[ix[i]])] = root(of[ix[i + 1]]); parent[root(of[ix[i + 1]])] = root(of[ix[i + 2]]); }
  return of.map(root);
}

/** how far the jaw swings when the mouth is wide open (radians) */
const JAW = 0.17;
/** the line between the lips at this point across the face */
const lipLine = (m: Marks, x: number) => m.slit - m.dip * (Math.min(Math.abs(x), 0.022) / 0.022) ** 2;

/** the vertices along the two lips where the mouth opens */
interface Edges { up: number[]; low: number[] }

/**
 * The free model's lips are joined across the front, so the mouth cannot open: every face crossing the line between them is cut there,
 * and the shallow slit behind them is taken out, leaving a true opening (mouthInside() goes behind it).
 */
function partLips(body: THREE.Mesh, m: Marks): Edges {
  const g = body.geometry, names = Object.keys(g.attributes), src = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const data = src.map((a) => Array.from({ length: a.count * a.itemSize }, (_, i) => a.getComponent((i / a.itemSize) | 0, i % a.itemSize)));
  const pos = src[names.indexOf('position')], ix = Array.from(g.getIndex()!.array), out: number[] = [], made = new Map<string, number>();
  let count = pos.count;
  const edges: Edges = { up: [], low: [] };
  const over = (i: number) => pos.getY(i) - lipLine(m, pos.getX(i));
  /** a new vertex where the edge from a to b meets the line, on the upper (1) or lower (-1) side of it */
  const cut = (a: number, b: number, side: 1 | -1) => {
    const key = `${Math.min(a, b)},${Math.max(a, b)},${side}`; let v = made.get(key); if (v !== undefined) return v;
    const t = over(a) / (over(a) - over(b)); made.set(key, (v = count++)); (side > 0 ? edges.up : edges.low).push(v);
    src.forEach((at, k) => {
      const n = at.itemSize, nearer = t < 0.5 ? a : b;
      for (let c = 0; c < n; c++) data[k].push(names[k].startsWith('skin') ? data[k][nearer * n + c] : data[k][a * n + c] * (1 - t) + data[k][b * n + c] * t);
    });
    const P = data[names.indexOf('position')]; P[v * 3 + 1] = lipLine(m, P[v * 3]) + side * 0.00001;
    return v;
  };
  for (let i = 0; i < ix.length; i += 3) {
    const t = [ix[i], ix[i + 1], ix[i + 2]], s = t.map((v) => over(v) >= 0);
    // the slit's own floor, roof and back wall are bare skin colour: taken out, so only the lips and the hollow behind them show
    if (t.every((v) => Math.abs(pos.getX(v)) <= m.corner + 0.0008 && over(v) < 0.0035 && over(v) > -0.0035 - (m.slit - m.seam) /* her inner surfaces lie below the line the lips are cut on */ && pos.getZ(v) > 0.05) && t.some((v) => pos.getZ(v) < 0.072)) continue;
    const at = Math.abs(pos.getX(t[0]) + pos.getX(t[1]) + pos.getX(t[2])) / 3 <= m.corner + 0.001 && t.every((v) => Math.abs(over(v)) < 0.01 && pos.getZ(v) > 0.05);
    if (!at || s.every((x) => x === s[0])) { out.push(...t); continue; }
    const l = [0, 1, 2].find((k) => s[k] !== s[(k + 1) % 3] && s[k] !== s[(k + 2) % 3])!, a = t[l], b = t[(l + 1) % 3], c = t[(l + 2) % 3], here = s[l] ? 1 : -1, there = -here as 1 | -1;
    out.push(a, cut(a, b, here), cut(a, c, here), cut(a, b, there), b, c, cut(a, b, there), c, cut(a, c, there));
  }
  names.forEach((n, k) => { const a = src[k], Type = a.array.constructor as new (v: number[]) => THREE.TypedArray; g.setAttribute(n, new THREE.BufferAttribute(new Type(data[k]), a.itemSize, a.normalized)); });
  g.setIndex(out);
  return edges;
}

let teethPaint: THREE.CanvasTexture[] | null = null;
/**
 * A row of teeth painted flat, so two simple bent strips read as teeth: [upper, lower]. Widest at the middle and smaller toward the
 * back. Each tooth is rounded off by its own shading, parted from its neighbour by a soft seam and a small notch at the biting edge,
 * with a little gum between them at the top. No outline round a tooth: hard ones looked frightening.
 */
function teeth(): THREE.CanvasTexture[] {
  return (teethPaint ??= [false, true].map((lower) => {
    const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    if (lower) { g.translate(0, H); g.scale(1, -1); } // drawn as an upper row, hanging from the gum, then turned over
    const sizes = lower ? [0.8, 0.86, 0.95, 0.9, 0.85] : [1.22, 0.94, 0.94, 0.82, 0.78], unit = W / 2 / sizes.reduce((a, b) => a + b, 0);
    const joins = [W / 2]; for (const side of [1, -1]) { let at = 0; for (const size of sizes) { at += size * unit; joins.push(W / 2 + side * at); } }
    joins.sort((a, b) => a - b);
    const edge = (x: number) => H - 5 - 9 * Math.abs((2 * x) / W - 1) ** 1.5; // the middle teeth reach a little further
    /** how far the tooth left of join i reaches: the one beside each front tooth is a touch short, the eye tooth comes to a point */
    const reach = (i: number) => { const n = Math.abs(i - 0.5 - (joins.length - 1) / 2) - 0.5; return n === 1 && !lower ? -5 : n === 2 ? 3 : 0; };
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, edge(0) - 9);
    for (let i = 1; i < joins.length; i++) {
      const a = joins[i - 1], b = joins[i], w = b - a, low = edge((a + b) / 2) + reach(i) + 3;
      g.lineTo(a + w * 0.04, edge(a) - 9); g.bezierCurveTo(a + w * 0.1, low, a + w * 0.3, low, (a + b) / 2, low); g.bezierCurveTo(b - w * 0.3, low, b - w * 0.1, low, b - w * 0.04, edge(b) - 9); g.lineTo(b, edge(b) - 9);
    }
    g.lineTo(W, 0); g.closePath();
    g.fillStyle = '#e9e1d4'; g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 1; i < joins.length; i++) { // each tooth is round: brighter down its middle, greyer toward its neighbours
      const a = joins[i - 1], b = joins[i], round = g.createLinearGradient(a, 0, b, 0);
      round.addColorStop(0, 'rgba(118,84,82,0.36)'); round.addColorStop(0.24, 'rgba(150,116,104,0.08)'); round.addColorStop(0.44, 'rgba(255,252,244,0.4)'); round.addColorStop(0.62, 'rgba(255,252,244,0.1)'); round.addColorStop(1, 'rgba(118,84,82,0.36)');
      g.fillStyle = round; g.fillRect(a, 0, b - a, H);
    }
    g.lineCap = 'round'; g.strokeStyle = 'rgba(112,70,68,0.52)'; g.lineWidth = 3.5;
    for (const x of joins.slice(1, -1)) { g.beginPath(); g.moveTo(x, H * 0.3); g.lineTo(x, edge(x) - 7); g.stroke(); }
    // the gum: mostly under the lip, coming down to a soft point between each pair
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, H * 0.4);
    for (let i = 1; i < joins.length; i++) { const a = joins[i - 1], b = joins[i]; g.quadraticCurveTo(a + (b - a) * 0.12, H * 0.27, (a + b) / 2, H * 0.27); g.quadraticCurveTo(b - (b - a) * 0.12, H * 0.27, b, H * 0.47); }
    g.lineTo(W, 0); g.closePath(); g.fillStyle = '#b06466'; g.fill();
    const under = g.createLinearGradient(0, 0, 0, H * 0.5); under.addColorStop(0, 'rgba(60,20,24,0.6)'); under.addColorStop(0.55, 'rgba(60,20,24,0.28)'); under.addColorStop(1, 'rgba(60,20,24,0)'); // shade from the lip
    g.fillStyle = under; g.fillRect(0, 0, W, H * 0.5);
    // toward the corners they fall into shadow
    const side = g.createLinearGradient(0, 0, W, 0), dark = (a: number) => `rgba(66,28,28,${a})`;
    side.addColorStop(0, dark(0.92)); side.addColorStop(0.18, dark(0.5)); side.addColorStop(0.38, dark(0)); side.addColorStop(0.62, dark(0)); side.addColorStop(0.82, dark(0.5)); side.addColorStop(1, dark(0.92));
    g.fillStyle = side; g.fillRect(0, 0, W, H);
    if (lower) { g.fillStyle = dark(0.18); g.fillRect(0, 0, W, H); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }));
}

/**
 * What is seen through the open mouth: a dark hollow, a painted row of teeth above and below, and a tongue. The free model has none of it.
 * Everything is placed in the body's own space; the lower teeth and tongue swing with the jaw.
 */
function mouthInside(m: Marks, body: THREE.Mesh, edges: Edges) {
  const group = new THREE.Group(), jaw = new THREE.Group(), hinge = V(0, m.slit + 0.041, 0.012);
  // drawn from the inside only, so its near side never shows: every line of sight through the lips ends on a dark wall
  const hollow = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16).scale(m.corner * 0.98, 0.022, 0.018), new THREE.MeshBasicMaterial({ color: '#3a1216', side: THREE.BackSide }));
  hollow.position.set(0, m.slit - 0.007, m.teeth - 0.0115); group.add(hollow);
  const COLS = 16;
  const [upper, lower] = teeth().map((map, i) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, COLS, 1), new THREE.MeshBasicMaterial({ map, color: i ? '#b9ada8' : '#ddd2cc', alphaTest: 0.5, side: THREE.DoubleSide })); mesh.frustumCulled = false; group.add(mesh);
    return mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  });
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(m.corner * 0.62, 0.0048, 0.014), new THREE.MeshBasicMaterial({ color: '#8f3f47' }));
  tongue.position.set(0, m.slit - 0.0088, m.teeth - 0.017).sub(hinge); jaw.add(tongue);
  jaw.position.copy(hinge); group.add(jaw);
  /** where a lip's edge is now, at x across the mouth: [height, depth] */
  const along = (ids: number[], x: number) => {
    const p = body.geometry.getAttribute('position');
    let front = -1; for (const i of ids) if (Math.abs(p.getX(i) - x) < 0.004) front = Math.max(front, p.getZ(i));
    let y = 0, z = 0, sum = 0;
    for (const i of ids) { const d = (p.getX(i) - x) / 0.0028, k = Math.exp(-d * d) * (p.getZ(i) > front - 0.005 ? 1 : 0.02) + 1e-9; y += p.getY(i) * k; z += p.getZ(i) * k; sum += k; }
    return [y / sum, z / sum];
  };
  /** the upper row is tucked under the upper lip and follows its curve; the lower only shows when the teeth are bared */
  function set(f: FaceParams) {
    const bare = f.bare ?? 0, open = gape(f);
    group.visible = open > 0.015 || bare > 0.05; if (!group.visible) return;
    jaw.rotation.x = open * JAW;
    const round = f.round ?? 0, wide = f.wide ?? 0, half = m.corner * 0.8 * (1 - 0.36 * round + 0.08 * wide);
    hollow.scale.x = 1 - 0.3 * round; // the cheeks come in with rounded lips, and the hollow must stay inside them
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * 2 - 1, x = u * half, [yu, zu] = along(edges.up, x), [yl, zl] = along(edges.low, x), depth = 0.0062 + 0.002 * u * u;
      // little shows when talking, more in a smile; the middle teeth hang lowest
      const show = (0.0027 + 0.0022 * Math.max(0, f.curve) + 0.0008 * wide) * (1 - 0.62 * u * u) * Math.max(0, 1 - 1.1 * round), top = yu + 0.0022 + 0.0022 * round, meet = (yu + yl) / 2;
      const bite = top - 0.0022 - show + (meet - (yu - show)) * bare; // where the upper teeth end: clenched, they meet the lower ones half way
      upper.setXYZ(c, x, top, zu - depth); upper.setXYZ(c + COLS + 1, x, bite, zu - depth);
      const peek = yl - 0.0013 + 0.0007 * wide + (meet - yl + 0.0011) * bare; // tucked behind the lower lip unless bared
      lower.setXYZ(c, x, peek, zl - depth - 0.0012); lower.setXYZ(c + COLS + 1, x, Math.min(peek, yl) - 0.0045, zl - depth - 0.0012);
    }
    upper.needsUpdate = lower.needsUpdate = true;
  }
  return { group, set };
}

/** how far this face drops the jaw: `gape` is extra opening that only these faces make */
const gape = (f: FaceParams) => Math.min(1, f.open + (f.gape ?? 0));

/** how the lips and jaw carry a point near the mouth: used by the skin, and by a beard over it */
function mouth(k_: Marks, f: FaceParams, x: number, y: number, z: number): [number, number, number] {
  const SLIT = lipLine(k_, x);
  let [X, Y, Z] = jawOpen(k_, f, SLIT, x, y, z);
  if (z <= 0.045) return [X, Y, Z];
  const u = Math.abs(x) / k_.corner, dy = y - SLIT, front = sm(0.045, 0.066, z), side = x > 0 ? 1 : -1;
  // a smile or frown is one smooth arc through both lips, fading out into the cheeks, so the lips keep their shape
  const across = u <= 1 ? 1 : Math.exp(-(((u - 1) / 0.75) ** 2)), up = Math.exp(-((dy / (dy > 0 ? 0.013 : 0.015)) ** 2)), bend = across * up * front;
  const curve = f.curve, arc = Math.min(1.25, u * u) - 0.28;
  Y += (curve * 0.0072 * arc + f.smirk * side * 0.0062 * Math.min(1.2, u * u)) * bend;
  X *= 1 + 0.11 * Math.max(0, f.curve) * bend; Z -= 0.0012 * Math.abs(curve) * Math.min(1, u * u) * bend;
  // an open mouth lifts the middle of the upper lip into a shallow arch, not a ruled line
  const span = Math.max(0, 1 - (u / PART) ** 2);
  if (gape(f) && dy >= 0) Y += 0.0012 * Math.min(1, gape(f) * 3) * span * Math.exp(-((dy / 0.011) ** 2)) * front;
  // bared teeth: the lips draw apart from them without the jaw dropping
  const bare = f.bare ?? 0;
  if (bare) Y += (dy >= 0 ? 0.003 : -0.0036) * bare * Math.max(0, 1 - Math.min(1, u / 0.95) ** 4) * Math.exp(-((dy / 0.012) ** 2)) * front;
  // the lips gather and push forward for "oh" and "oo", and draw out for "ee"
  const round = f.round ?? 0, wide = f.wide ?? 0;
  if (round || wide) {
    const near = (1 - sm(k_.corner * 0.9, k_.corner * 2.3, Math.abs(x))) * (1 - sm(0.006, 0.028, Math.abs(dy))) * sm(0.045, 0.07, z);
    Y += 0.0022 * round * near * Math.min(1, gape(f) * 3) * (1 - Math.min(1, u) ** 2) * (dy >= 0 ? 1 : -1);
    X *= 1 - 0.42 * round * near + 0.1 * wide * near; Z += 0.006 * round * near;
  }
  return [X, Y, Z];
}
/** how much of the mouth's width opens */
const PART = 0.9;
function jawOpen(k_: Marks, f: FaceParams, SLIT: number, x: number, y: number, z: number): [number, number, number] {
  const x0 = x, y0 = y, jaw = gape(f) * JAW, hy = SLIT + 0.041, hz = 0.012;
  // the jaw: everything below the lips swings down about the hinge by the ears
  if (z > 0.02 && y0 > SLIT - 0.094 && y0 < SLIT && jaw) {
    const k = (1 - sm(0.018, 0.05, Math.abs(x0))) * sm(SLIT - 0.089, SLIT - 0.032, y0) * sm(0.03, 0.07, z) * (1 - Math.min(1, Math.abs(x0) / (k_.corner * PART)) ** 2 * (1 - sm(0.004, 0.035, SLIT - y0))) /* the opening is an almond: the lips stay together toward the corners */, a = jaw * k, c = Math.cos(a), sn = Math.sin(a), dy = y - hy, dz = z - hz;
    y = hy + dy * c - dz * sn; z = hz + dy * sn + dz * c;
  }
  return [x, y, z];
}

function faceRig(k_: Marks, body: THREE.Mesh, brows: THREE.Mesh, eyes: THREE.Mesh, beard: { mesh: THREE.Mesh; rest: Float32Array; toHead: THREE.Matrix4 } | null) {
  const rest = (m: THREE.Mesh) => Float32Array.from((m.geometry.getAttribute('position') as THREE.BufferAttribute).array);
  const B = rest(body), R = rest(brows), E = rest(eyes);
  // the inside of the mouth is dark
  const n = B.length / 3, col = new Float32Array(n * 3).fill(1);
  for (let i = 0; i < n; i++) { const x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2]; const line = lipLine(k_, x); if (Math.abs(x) < k_.corner - (k_.dip ? 0 : 0.007) && y > line - k_.dark[0] && y < line + k_.dark[1] && z > 0.05 && z < k_.dark[2]) col.set([0.22, 0.08, 0.08], i * 3); }
  body.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // brows and lash lines are separate islands of the same mesh: the high ones are brows
  const isle = islands(brows.geometry), mean = new Map<number, [number, number, number]>();
  isle.forEach((k, i) => { const m = mean.get(k) ?? mean.set(k, [0, 0, 0]).get(k)!; m[0] += R[i * 3]; m[1] += R[i * 3 + 1]; m[2]++; });
  const part = isle.map((k) => { const m = mean.get(k)!; return { brow: m[1] / m[2] > k_.ey + 0.0094, side: m[0] > 0 ? 1 : -1 }; });
  /** how far the upper lid comes down at this point, as a share of a full blink */
  const upper = (x: number, y: number, z: number) => {
    const u = (Math.abs(x) - k_.ex) / (0.0195 * k_.size); if (Math.abs(u) >= 1 || z < k_.ez - 0.01 || y < k_.ey + 0.0014 || y > k_.ey + 0.0154) return 0;
    return (1 - u ** 4) * (1 - sm(k_.ey + 0.0059, k_.ey + 0.0154, y));
  };
  const lower = (x: number, y: number, z: number) => {
    const u = (Math.abs(x) - k_.ex) / (0.0195 * k_.size); if (Math.abs(u) >= 1 || z < k_.ez - 0.01 || y > k_.ey - 0.0041 || y < k_.ey - 0.0206) return 0;
    return (1 - u ** 4) * sm(k_.ey - 0.0206, k_.ey - 0.0076, y);
  };
  const set = (m: THREE.Mesh, i: number, x: number, y: number, z: number) => (m.geometry.getAttribute('position') as THREE.BufferAttribute).setXYZ(i, x, y, z);
  const done = (m: THREE.Mesh) => ((m.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true);
  let was = '';
  return (f: FaceParams, blink: number) => {
    const key = [f.brow, f.lift, f.asym, f.lid, f.curve, f.smirk, f.open, f.round ?? 0, f.wide ?? 0, f.bare ?? 0, f.gape ?? 0, f.gazeX, f.gazeY, blink].map((v) => v.toFixed(3)).join();
    if (key === was) return; was = key;
    // lids: 1 is relaxed, lower is narrowed, higher is wide
    const glad = Math.max(0, f.curve), down = clamp(((1 - f.lid) * 0.0085 * (1 - 0.45 * glad) + (f.gape ?? 0) * 0.0065 + blink * 0.0112) * k_.size, -0.0024, 0.0112 * k_.size), up = glad * 0.0034 + Math.max(0, 0.75 - f.lid) * 0.003;
    for (let i = 0; i < n; i++) {
      let x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2];
      if (z > 0.02 && y > k_.slit - 0.074 && y < k_.ey + 0.022) {
        const u = upper(x, y, z), l = lower(x, y, z); if (u) { y -= down * u; z += 0.0016 * u * clamp(down / 0.01, 0, 1); } if (l) { y += up * l; z += 0.0004 * l; }
        [x, y, z] = mouth(k_, f, x, y, z);
      }
      set(body, i, x, y, z);
    }
    done(body);
    for (let i = 0; i < part.length; i++) {
      const p = part[i]; let x = R[i * 3], y = R[i * 3 + 1], z = R[i * 3 + 2];
      if (p.brow) {
        const cx = p.side * (k_.ex + 0.0012), by = k_.ey + 0.019, a = f.brow * 0.62 * p.side, c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - by;
        x = cx + dx * c - dy * s; y = by + dx * s + dy * c + f.lift * 0.34 + (p.side > 0 ? f.asym : -f.asym * 0.35) * 0.3; z += 0.0012 + Math.abs(a) * 0.002;
      } else { const u = (Math.abs(x) - k_.ex) / (0.0195 * k_.size), k = Math.max(0, 1 - Math.min(1, u * u * u * u)); if (y > k_.ey - 0.0011) { y -= down * k; z += 0.0016 * k * clamp(down / 0.01, 0, 1); } else y += up * k; }
      set(brows, i, x, y, z);
    }
    done(brows);
    const yaw = f.gazeX * 0.3, pitch = -f.gazeY * 0.22, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0)), v = V();
    for (let i = 0; i < E.length / 3; i++) {
      const c = V(E[i * 3] > 0 ? k_.ex : -k_.ex, k_.ey, k_.ez); v.set(E[i * 3], E[i * 3 + 1], E[i * 3 + 2]).sub(c).applyQuaternion(q).add(c); set(eyes, i, v.x, v.y, v.z);
    }
    done(eyes);
    if (beard) {
      const v = V(), P = beard.rest;
      for (let i = 0; i < P.length / 3; i++) { v.set(...mouth(k_, f, P[i * 3], P[i * 3 + 1], P[i * 3 + 2])).applyMatrix4(beard.toHead); set(beard.mesh, i, v.x, v.y, v.z); }
      done(beard.mesh);
    }
  };
}

// ---------------------------------------------------------------- the person
export interface UbcPose { t: number; speed: number; phase: number; face: FaceParams; blink: number; look?: THREE.Vector3 | null }

export function createUbc(pack: Pack, o: UbcOptions = {}) {
  const her = pack.who === 'female';
  const opt = { skin: 'light' as const, hair: 'Parted' as const, hairColour: '#3a2a20', beard: false, outfit: 'suit' as const, suit: '#2f5f9a', trim: '#1c2130', accent: '#ffb21e', top: her ? '#3f8f86' : '#b5503c', bottom: '#41597a', shoes: '#d9d5cc', ...o };
  const marks = MARKS[pack.who];
  const group = cloneSkinned(pack.scene) as THREE.Group, meshes = new Map<string, THREE.Mesh>();
  group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { meshes.set(m.name, m); m.geometry = m.geometry.clone(); m.frustumCulled = false; m.castShadow = true; } });
  const body = meshes.get('body') as THREE.SkinnedMesh, brows = meshes.get('brows') as THREE.SkinnedMesh, eyes = meshes.get('eyes') as THREE.SkinnedMesh;
  const custom = o.custom, hairColour = new THREE.Color(opt.hairColour).multiplyScalar(1.7), mats = new Map<THREE.Texture, THREE.Material>();
  const hairMat = (map: THREE.Texture) => mats.get(map) ?? mats.set(map, toon({ color: hairColour, map, spec: 0, person: true })).get(map)!;
  body.material = toon({ color: custom?.skin ?? (opt.skin === 'dark' ? new THREE.Color(0.66, 0.6, 0.58) : new THREE.Color(1.16, 1.14, 1.13)), map: opt.skin === 'dark' ? pack.tex.dark : pack.tex.light, vertexColors: true, spec: 0, person: true });
  eyes.material = toon({ color: '#ffffff', map: custom?.eyes ?? pack.tex.eye, spec: 0.25, person: true }); brows.material = hairMat(her ? pack.tex.hair2 : pack.tex.hair); eyes.castShadow = false; brows.castShadow = false;
  jawToHead(body, marks.slit); allToHead(brows); allToHead(eyes);
  const lips = partLips(body, marks);

  group.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Object3D>(), bindQ = new Map<THREE.Object3D, THREE.Quaternion>(), bindP = new Map<THREE.Object3D, THREE.Vector3>();
  for (const b of body.skeleton.bones) { bones.set(b.name, b); bindQ.set(b, b.getWorldQuaternion(new THREE.Quaternion())); bindP.set(b, b.getWorldPosition(V())); }
  const bone = (n: string) => bones.get(n)!;
  const head = bone('Head');

  // hair and beard hang on the head bone
  const toHead = head.matrixWorld.clone().invert();
  let beard: { mesh: THREE.Mesh; rest: Float32Array; toHead: THREE.Matrix4 } | null = null;
  const hang = (name: string) => {
    const m = meshes.get(name)!; m.material = hairMat(name === 'Hair_Long' || name === 'Hair_Buns' ? pack.tex.hair2 : pack.tex.hair); const g = m.geometry; if (name === 'Hair_Beard') custom?.beard?.(g, marks); if (name === 'Hair_Beard') beard = { mesh: m, rest: Float32Array.from((g.getAttribute('position') as THREE.BufferAttribute).array), toHead }; g.applyMatrix4(toHead); head.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    const hull = new THREE.Mesh(g, characterOutline); hull.userData.outline = true; m.add(hull);
  };
  // styles the pack has no model for are made from its long hair (hairstyles.ts)
  const made = custom?.hair?.((name) => meshes.get(name)!.geometry.clone()) ?? [];
  for (const n of [...Object.values(UBC_HAIR), 'Hair_Beard']) { const m = meshes.get(n); if (!m) continue; if ((n === UBC_HAIR[opt.hair] && !custom?.bald) || (n === 'Hair_Beard' && opt.beard)) hang(n); else m.removeFromParent(); }
  for (const h of made) {
    const rest = h.moves ? Float32Array.from((h.geo.getAttribute('position') as THREE.BufferAttribute).array) : null;
    const g = h.geo.applyMatrix4(toHead), mesh = new THREE.Mesh(g, h.tie ? toon({ color: '#23252e', spec: 0, person: true }) : hairMat(h.map === 'hair2' ? pack.tex.hair2 : pack.tex.hair)); mesh.castShadow = true; mesh.frustumCulled = false; head.add(mesh); if (rest) beard = { mesh, rest, toHead };
    const hull = new THREE.Mesh(g, characterOutline); hull.userData.outline = true; mesh.add(hull);
  }

  if (custom) custom.dress(body, (n) => bindP.get(bone(n))!, marks); else dress(body, opt as Dress, (n) => bindP.get(bone(n))!);
  // no ink on the face itself: lines round the nose, lips and eyes turn a face into a mask, above all when it is small
  inkFor(body, (p) => p.z > 0.035 && Math.abs(p.x) < 0.075 && p.y > marks.slit - 0.04 && p.y < marks.slit + 0.13);
  const casual = opt.outfit === 'casual', fit = her ? 0.9 : 1;
  // shoes: a soft last on each foot bone, so no toes show
  const shoeM = toon({ color: casual ? new THREE.Color(opt.shoes) : new THREE.Color(opt.trim).multiplyScalar(0.55), spec: 0 }), soleM = toon({ color: casual ? '#8d8f96' : '#3a3f4e', spec: 0 });
  for (const s of custom ? [] : ['l', 'r']) {
    const foot = bone(`foot_${s}`), x = bindP.get(foot)!.x, inv = foot.matrixWorld.clone().invert();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y: number, z: number) => { g.translate(x, y, z); g.applyMatrix4(inv); const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; foot.add(mesh); const hull = new THREE.Mesh(g, characterOutline); hull.userData.outline = true; mesh.add(hull); };
    add(shoeGeo().scale(fit, 1, fit), shoeM, 0.05, -0.012); add(shoeGeo().scale(1.04 * fit, 0.22, 1.02 * fit), soleM, 0.011, -0.012);
  }
  const rig = faceRig(marks, body, brows, eyes, beard), inside = mouthInside(marks, body, lips);
  toHead.decompose(inside.group.position, inside.group.quaternion, inside.group.scale); head.add(inside.group);
  const face = (f: FaceParams, blink: number) => { rig(f, blink); inside.set(f); };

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

  // ---- the ready-made animations: read straight from their keys, bone by bone
  const local0 = body.skeleton.bones.map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
  const rest = () => { for (const l of local0) { l.b.quaternion.copy(l.q); l.b.position.copy(l.p); } };
  const tracks = new Map<THREE.AnimationClip, { bone: THREE.Object3D; moves: boolean; at: { evaluate(t: number): ArrayLike<number> } }[]>();
  const keysOf = (clip: THREE.AnimationClip) => tracks.get(clip) ?? tracks.set(clip, clip.tracks.flatMap((t) => {
    const [name, prop] = t.name.split('.'), b = bones.get(name); if (!b) return [];
    return [{ bone: b, moves: prop === 'position', at: (t as unknown as { createInterpolant(): { evaluate(t: number): ArrayLike<number> } }).createInterpolant() }];
  })).get(clip)!;
  const sample = (clip: THREE.AnimationClip, time: number) => { for (const k of keysOf(clip)) { const v = k.at.evaluate(time) as number[]; if (k.moves) k.bone.position.fromArray(v); else k.bone.quaternion.fromArray(v); } };
  let playing: THREE.AnimationClip | null = null, clock = 0, dirty = false;
  /** play one of the ready-made animations instead of the game's own walk; the face still does as it is told */
  function play(clip: THREE.AnimationClip, dt: number, f: FaceParams, blink: number) {
    if (playing !== clip) { rest(); playing = clip; clock = 0; }
    clock += dt; sample(clip, clock % clip.duration); dirty = true;
    head.quaternion.multiply(E(f.pitch, f.yaw, f.roll));
    face(f, blink); group.updateMatrixWorld(true);
  }

  // ---- the relaxed walk: part ours, part theirs, taken joint by joint at the same point of the stride
  /** how much of their walk each part takes: the swing of hips and shoulders and the softness of the arms, but little of the hunched head and soft knees */
  const theirs = (n: string) => n === 'pelvis' ? 0.5 : n.startsWith('spine') ? 0.3 : n.startsWith('neck') || n === 'Head' ? 0.04 : n.startsWith('clavicle') ? 0.35 : n.startsWith('upperarm') ? 0.35
    : n.startsWith('lowerarm') ? 0.5 : n.startsWith('hand') ? 0.6 : /^(thigh|calf)/.test(n) ? 0.27 : /^(foot|ball)/.test(n) ? 0.25 : 0.45;
  const soles = ['l', 'r'].map((s) => {
    const foot = bone(`foot_${s}`), toe = bone(`ball_${s}`), x = bindP.get(foot)!.x;
    return [[foot, V(x, 0, bindP.get(foot)!.z - 0.055).applyMatrix4(foot.matrixWorld.clone().invert())], [toe, V(x, 0, bindP.get(toe)!.z + 0.06).applyMatrix4(toe.matrixWorld.clone().invert())]] as [THREE.Object3D, THREE.Vector3][];
  });
  const lowest = () => Math.min(...soles.flat().map(([b, p]) => local(p.clone().applyMatrix4(b.matrixWorld)).y));
  const offsets = new Map<THREE.AnimationClip, number>();
  /** where in their clip our stride begins: line up the moments the left foot is furthest forward */
  function offsetOf(clip: THREE.AnimationClip, speed: number) {
    let o = offsets.get(clip); if (o !== undefined) return o;
    let a = 0, b = 0, za = -1e9, zb = -1e9;
    for (let i = 0; i < 40; i++) {
      rest(); sample(clip, (i / 40) * clip.duration); group.updateMatrixWorld(true);
      const z = local(bone('foot_l').getWorldPosition(V())).z - local(pelvis.getWorldPosition(V())).z; if (z > za) { za = z; a = i / 40; }
      const w = walkPose(i / 40, speed).feet[1].z; if (w > zb) { zb = w; b = i / 40; }
    }
    offsets.set(clip, o = a - b); dirty = true; return o;
  }
  function stroll(clip: THREE.AnimationClip, f: UbcPose) {
    const off = offsetOf(clip, f.speed);
    pose(f);
    const keys = keysOf(clip), mine = keys.map((k) => (k.moves ? k.bone.position.clone() : k.bone.quaternion.clone()));
    const u = (((f.phase / TAU + off) % 1) + 1) % 1; sample(clip, u * clip.duration);
    keys.forEach((k, i) => {
      if (k.moves) k.bone.position.lerp(mine[i] as THREE.Vector3, 0.5);
      else k.bone.quaternion.slerp(mine[i] as THREE.Quaternion, 1 - theirs(k.bone.name));
    });
    group.updateMatrixWorld(true);
    // whatever the mix did to the legs, the lower foot stands on the floor
    const at = pelvis.getWorldPosition(V()); at.y -= lowest() * group.getWorldScale(V()).y; pelvis.position.copy(pelvis.parent!.worldToLocal(at));
    group.updateMatrixWorld(true); dirty = true;
  }
  /** how fast the floor must pass under the relaxed walk for a planted foot to stay planted (m/s), for this walking speed */
  function strollSpeed(clip: THREE.AnimationClip, speed: number) {
    const N = 48, still: FaceParams = { brow: 0, lift: 0, asym: 0, lid: 1, curve: 0, smirk: 0, open: 0, gazeX: 0, gazeY: 0, yaw: 0, pitch: 0, roll: 0 };
    let was: number[] | null = null, down = -1, sum = 0, n = 0;
    for (let i = 0; i <= N; i++) {
      stroll(clip, { t: 0, speed, phase: (i / N) * TAU, face: still, blink: 0 });
      const zs = soles.map((s) => local(s[1][1].clone().applyMatrix4(s[1][0].matrixWorld)).z), ys = soles.map((s) => Math.min(...s.map(([b, p]) => local(p.clone().applyMatrix4(b.matrixWorld)).y)));
      const d = ys[0] < ys[1] ? 0 : 1;
      if (was && d === down && zs[d] < was[d]) { sum += was[d] - zs[d]; n++; }
      was = zs; down = d;
    }
    return n ? speed * ((sum / n) * N) / stride(speed) : speed;
  }
  function pose(f: UbcPose) {
    if (dirty) { rest(); dirty = false; playing = null; }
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
  const UPPER = len('upperarm_l', 'lowerarm_l'), FORE = len('lowerarm_l', 'hand_l');
  // ---- arms: what each is doing is posed from this body's own measurements (armpose.ts)
  let marksAt: Landmarks | null = null;
  function landmarks(): Landmarks {
    if (marksAt) return marksAt;
    const p = body.geometry.getAttribute('position'), pelvisY = bindP.get(bone('pelvis'))!.y, shoulder = bindP.get(bone('upperarm_l'))!.clone(), headAt = bindP.get(head)!;
    const rows = new Map<number, number>(); let hipX = 0, top = 0, faceZ = 0;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
      if (x < 0.1) { const q = Math.round(y / 0.03); rows.set(q, Math.max(rows.get(q) ?? -1, z)); }
      if (Math.abs(y - pelvisY - 0.07) < 0.04 && x < shoulder.x + 0.03) hipX = Math.max(hipX, x);
      if (x < 0.1) top = Math.max(top, y);
      if (x < 0.02 && Math.abs(y - marks.slit) < 0.015) faceZ = Math.max(faceZ, z);
    }
    const front = (y: number) => { const q = Math.round(y / 0.03); return Math.max(rows.get(q - 1) ?? 0.08, rows.get(q) ?? 0.08, rows.get(q + 1) ?? 0.08); };
    return (marksAt = { shoulder, pelvisY, eyeY: headAt.y + 0.085, mouthY: marks.slit, headTop: top, headZ: faceZ, hipX, front });
  }
  interface Held { off: THREE.Vector3; pole: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 }
  const held: ({ kind: string; was: Held | null; now: Held; blend: number } | null)[] = [null, null];
  /** turn a frame of two directions (as modelled) onto another (as posed) */
  const frame = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)); };
  const onto = (from: THREE.Vector3, fromSide: THREE.Vector3, to: THREE.Vector3, toSide: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(frame(to, toSide).multiply(frame(from, fromSide).transpose()));
  function armPose(r: Follow, i: number, s: 'l' | 'r', k: number, chest: THREE.Quaternion) {
    const a = r.arms[i], cl = bone(`clavicle_${s}`), L = landmarks();
    world.set(cl, chest.clone().multiply(bindQ.get(cl)!)); cl.quaternion.copy(parentQ(cl).clone().invert().multiply(world.get(cl)!)); group.updateMatrixWorld(true);
    const sh = local(bone(`upperarm_${s}`).getWorldPosition(V())), inv = chest.clone().invert();
    const wish = armWish(a.kind, k, r.t, L, a.wrist, r.legs[i]);
    let goal: Held;
    if (wish) {
      const at = wish.space === 'root' ? wish.wrist : wish.wrist.clone().sub(L.shoulder.clone().setX(k * L.shoulder.x)).applyQuaternion(chest).add(sh);
      if (wish.space === 'body') at.y += r.lift;
      const turn = (v: THREE.Vector3) => (wish.space === 'body' ? v.clone() : v.clone().applyQuaternion(inv));
      goal = { off: at.sub(sh).applyQuaternion(inv), pole: turn(wish.pole), fingers: turn(wish.fingers), palm: turn(wish.palm) };
    } else { // hanging: the shape of the swing matters, not where the hand is
      const off = a.wrist.clone().sub(a.shoulder).applyQuaternion(inv); off.x += k * 0.015;
      if (k * (sh.x + off.x) < L.hipX + 0.075) off.x = k * (L.hipX + 0.075) - sh.x; // hands clear the hips
      const along = off.clone().normalize();
      goal = { off, pole: V(k * 0.3, -0.15, -1), fingers: along.add(V(-k * 0.04, 0, 0.08)), palm: V(-k, 0, -0.1) };
    }
    // a change of activity is eased over about a third of a second; a swing already under way is followed exactly
    let h = held[i];
    if (!h || r.dt <= 0 || r.dt > 0.5) h = held[i] = { kind: a.kind, was: null, now: goal, blend: 1 };
    else {
      if (h.kind !== a.kind) { const b = h.blend; h.was = h.was && b < 1 ? mix(h.was, h.now, b) : h.now; h.blend = 0; h.kind = a.kind; }
      h.now = goal; h.blend = Math.min(1, h.blend + r.dt / 0.4);
    }
    const g = h.was && h.blend < 1 ? mix(h.was, h.now, h.blend) : h.now;
    const wrist = g.off.clone().applyQuaternion(chest).add(sh), arm = ik(sh, wrist, UPPER, FORE, g.pole.clone().applyQuaternion(chest));
    const upDir = arm.mid.clone().sub(sh).normalize(), lowDir = arm.end.clone().sub(arm.mid).normalize();
    // the upper arm: along its line, twisted so that the elbow folds the way it is meant to
    const fwd = V(0, 0, 1).applyQuaternion(chest), bend = lowDir.clone().addScaledVector(upDir, -lowDir.dot(upDir)), share = sm(0.15, 0.6, bend.length());
    const side = bend.normalize().multiplyScalar(share).addScaledVector(fwd, 1 - share);
    const bindUp = bindP.get(bone(`lowerarm_${s}`))!.clone().sub(bindP.get(bone(`upperarm_${s}`))!).normalize();
    const qUp = onto(bindUp, V(0, 0, 1), upDir, side); by(`upperarm_${s}`, qUp);
    const bindLow = bindP.get(bone(`hand_${s}`))!.clone().sub(bindP.get(bone(`lowerarm_${s}`))!).normalize();
    const qLow = new THREE.Quaternion().setFromUnitVectors(bindLow.clone().applyQuaternion(qUp), lowDir).multiply(qUp);
    // the hand: fingers and palm as asked (the wrist only bends so far), with most of the turn taken up along the forearm
    const hand = bone(`hand_${s}`), middle = bones.get(`middle_01_${s}`) ?? hand.children[0];
    const bindF = bindP.get(middle)!.clone().sub(bindP.get(hand)!).normalize();
    const fingersAt = g.fingers.clone().applyQuaternion(chest).normalize(), bent = fingersAt.angleTo(lowDir);
    const give = a.kind === 'cross' || a.kind === 'helmet' ? 1.25 : 0.8;
    if (bent > give) fingersAt.copy(lowDir).applyAxisAngle(lowDir.clone().cross(fingersAt).normalize(), give);
    const want = onto(bindF, V(0, -1, 0), fingersAt, g.palm.clone().applyQuaternion(chest)).multiply(bindQ.get(hand)!);
    const loose = qLow.clone().multiply(bindQ.get(hand)!), delta = want.clone().multiply(loose.invert());
    const along = lowDir.clone().multiplyScalar(V(delta.x, delta.y, delta.z).dot(lowDir)), twist = new THREE.Quaternion(along.x, along.y, along.z, delta.w).normalize();
    by(`lowerarm_${s}`, new THREE.Quaternion().slerp(twist, 0.7).multiply(qLow));
    turn(hand, want);
  }
  const mix = (a: Held, b: Held, t: number): Held => { const k = t * t * (3 - 2 * t), f = (p: THREE.Vector3, q: THREE.Vector3) => p.clone().lerp(q, k); return { off: f(a.off, b.off), pole: f(a.pole, b.pole), fingers: f(a.fingers, b.fingers), palm: f(a.palm, b.palm) }; };
  /** stand, sit, reach and walk exactly as another rig does, with these bones */
  function follow(r: Follow, f: FaceParams, blink: number) {
    if (dirty) { rest(); dirty = false; playing = null; }
    world.clear(); group.updateMatrixWorld(true);
    const P = r.pelvis, pelvisQ = E(0, P.yaw, P.roll), chest = r.torso.q;
    pelvis.position.copy(pelvis.parent!.worldToLocal(V(P.x, P.y + RISE, pelvisZ).applyMatrix4(group.matrixWorld)));
    by('pelvis', pelvisQ);
    for (let i = 1; i <= 3; i++) by(`spine_0${i}`, pelvisQ.clone().slerp(chest, i / 3));
    by('neck_01', chest.clone().multiply(new THREE.Quaternion().slerp(r.head, 0.4)));
    by('Head', chest.clone().multiply(r.head));
    group.updateMatrixWorld(true);
    for (const [s, k] of [['l', 1], ['r', -1]] as const) {
      const i = k > 0 ? 1 : 0, L = r.legs[i], hip = local(bone(`thigh_${s}`).getWorldPosition(V()));
      const target = L.ankle.clone(); target.y += ANKLE - ANKLE_Y;
      const bend = L.knee.clone().sub(L.hip.clone().lerp(L.ankle, 0.5)); bend.z += 0.02;
      const leg = ik(hip, target, THIGH, SHIN, bend);
      toward(`thigh_${s}`, `calf_${s}`, leg.mid.clone().sub(hip)); toward(`calf_${s}`, `foot_${s}`, leg.end.clone().sub(leg.mid));
      by(`foot_${s}`, L.foot); const toe = new THREE.Euler().setFromQuaternion(L.foot, 'YXZ'); by(`ball_${s}`, E(Math.min(0, toe.x), toe.y, 0));
      armPose(r, i, s, k, chest);
    }
    for (const b of fingers) {
      const s = b.name.endsWith('_l') ? 1 : -1, p = bindQ.get(b.parent!)!, arm = r.arms[s > 0 ? 1 : 0], bend = arm.grip ? 0.95 : arm.kind === 'cross' || arm.kind === 'helmet' ? 0.5 : 0.3, curl = E(0, 0, -s * (b.name.startsWith('thumb') ? (arm.grip ? 0.3 : 0.12) : bend));
      b.quaternion.copy(p.clone().invert().multiply(curl).multiply(bindQ.get(b)!));
    }
    face(f, blink);
    group.updateMatrixWorld(true);
  }
  return {
    group, pose, play, stroll, strollSpeed, follow, bone, landmarks,
    /** where his face is, for a camera */
    headAt: (to: THREE.Vector3) => head.getWorldPosition(to).add(V(0, 0.085, 0.02)),
    dispose() { group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); },
  };
}
export type Ubc = ReturnType<typeof createUbc>;

