import type { HelmetState } from './helmet.ts';
import { DEFAULT_WEAR, readWear, wearFor, type Wear } from './wardrobe.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './toon.ts';

/**
 * The shared look of every 3D person: a Technic-style figure, person shaped without being realistic. One body, endless individuals: skin tone, hair style and colour, clothes, build.
 * This file builds the HEAD (a rounded-box skull with a jaw, brow-set eyes, nose, ears) and the HAIR (built from overlapping locks in src/art/hair.ts) and lists the palettes to pick from.
 * The rig that poses the body is src/art/figure.ts.
 */
export type HairStyle = 'bald' | 'crop' | 'side' | 'quiff' | 'long' | 'bob' | 'pony' | 'bun' | 'curly' | 'mohawk';
export const HAIR_STYLES: HairStyle[] = ['bald', 'crop', 'side', 'quiff', 'long', 'bob', 'pony', 'bun', 'curly', 'mohawk'];
export const SKIN_TONES: { name: string; skin: string; shade: string }[] = [
  { name: 'Porcelain', skin: '#f3d3b8', shade: '#d6ae90' }, { name: 'Fair', skin: '#e8b890', shade: '#c9966c' }, { name: 'Light', skin: '#e2b48f', shade: '#c4946f' }, { name: 'Tan', skin: '#c68a62', shade: '#a86f4b' },
  { name: 'Olive', skin: '#b98a5e', shade: '#9a6f46' }, { name: 'Brown', skin: '#9a6a48', shade: '#7d5236' }, { name: 'Deep', skin: '#7a5236', shade: '#5f3e28' }, { name: 'Ebony', skin: '#55372a', shade: '#412a20' },
];
export const HAIR_COLOURS: { name: string; hair: string }[] = [
  { name: 'Black', hair: '#17141a' }, { name: 'Brown', hair: '#3a2a1c' }, { name: 'Chestnut', hair: '#5a3a24' }, { name: 'Auburn', hair: '#7a3a22' }, { name: 'Blonde', hair: '#d8b45a' },
  { name: 'Silver', hair: '#b9bcc6' }, { name: 'Teal', hair: '#2a9a9a' }, { name: 'Pink', hair: '#e0709a' }, { name: 'Blue', hair: '#3a5ad0' },
];
/** body proportions: size scales the whole figure; shoulders, hips and waist are width multipliers; sex picks the finer body details (bust, lashes, softer brows and head) */
export interface Build { size?: number; shoulders?: number; hips?: number; waist?: number; sex?: 'm' | 'f' }
export const BODY_MALE: Build = { size: 1, shoulders: 1.05, hips: 0.98, waist: 1, sex: 'm' };
export const BODY_FEMALE: Build = { size: 0.95, shoulders: 0.86, hips: 1.17, waist: 0.88, sex: 'f' };
export const BUILD_FEMALE = BODY_FEMALE;
export const BODIES: { id: string; name: string; build: Build }[] = [{ id: 'male', name: 'Male', build: BODY_MALE }, { id: 'female', name: 'Female', build: BODY_FEMALE }];
/** how wide the frame is, whichever body */
export const BUILDS: { id: string; name: string; w: number }[] = [{ id: 'slight', name: 'Slight', w: 0.93 }, { id: 'average', name: 'Average', w: 1 }, { id: 'sturdy', name: 'Sturdy', w: 1.13 }];
export type BeardStyle = 'none' | 'stubble' | 'moustache' | 'goatee' | 'short' | 'full';
export const BEARDS: { id: BeardStyle; name: string }[] = [{ id: 'none', name: 'None' }, { id: 'stubble', name: 'Stubble' }, { id: 'moustache', name: 'Moustache' }, { id: 'goatee', name: 'Goatee' }, { id: 'short', name: 'Short beard' }, { id: 'full', name: 'Full beard' }];
export const EYE_COLOURS: { name: string; iris: string }[] = [
  { name: 'Brown', iris: '#3a2a20' }, { name: 'Hazel', iris: '#7a5a2a' }, { name: 'Green', iris: '#3a8a5a' }, { name: 'Blue', iris: '#3a6a9a' }, { name: 'Grey', iris: '#7a8a9a' }, { name: 'Violet', iris: '#7a4aa0' },
];
/** everything the character creator changes, as saved */
export interface AvatarLook { hair: HairStyle; hairColour: string; beard: BeardStyle; skin: string; iris: string; body: string; build: string; suit: string; suitD: string; wear: Wear; helmet?: HelmetState }
export const DEFAULT_LOOK: AvatarLook = { hair: 'side', hairColour: '#2a1f1a', beard: 'none', skin: '#c68a62', iris: '#3a2a20', body: 'male', build: 'average', suit: '#3f6f9a', suitD: '#2b3d58', wear: DEFAULT_WEAR };
/** the frame a look asks for: the body, its width scaled by the build */
export function frameOf(l: Pick<AvatarLook, 'body' | 'build'>): Build {
  const b = BODIES.find((x) => x.id === l.body)?.build ?? BODY_MALE, w = BUILDS.find((x) => x.id === l.build)?.w ?? 1;
  return { ...b, shoulders: b.shoulders! * w, hips: b.hips! * w, waist: b.waist! * w };
}
/** a saved look, anything illegal replaced by the default */
export function readLook(x: unknown): AvatarLook {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, helmet: { helmet?: HelmetState } = o.helmet === 'on' || o.helmet === 'away' ? { helmet: o.helmet } : {}, // (no entry means carried)
     hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d), D = DEFAULT_LOOK;
  return { ...helmet, hair: HAIR_STYLES.includes(o.hair as HairStyle) ? (o.hair as HairStyle) : D.hair, hairColour: hex(o.hairColour, D.hairColour), beard: BEARDS.some((b) => b.id === o.beard) ? (o.beard as BeardStyle) : D.beard, skin: hex(o.skin, D.skin), iris: hex(o.iris, D.iris),
    body: BODIES.some((b) => b.id === o.body) ? (o.body as string) : D.body, build: BUILDS.some((b) => b.id === o.build) ? (o.build as string) : D.build, suit: hex(o.suit, D.suit), suitD: hex(o.suitD, D.suitD), wear: wearFor(readWear(o.wear), BODIES.find((b) => b.id === o.body)?.build.sex === 'f' ? 'f' : 'm') };
}

export type PartFn = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, ink?: boolean) => THREE.Mesh;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- the skull: a smooth sculpted shape, different for a masculine and a feminine head (set with setHeadSex before building a face, hair or beard: they all follow this surface)
export const HEAD = { hx: 0.15, hy: 0.17, hz: 0.158, cy: 0.17 };
let curSex: 'm' | 'f' = 'm';
/** which head shape `headPoint` (and so the skull, hair caps, beards and face-surface lookups) uses from now on */
export const setHeadSex = (s: 'm' | 'f') => { curSex = s; };
export const headSex = () => curSex;
const bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
/**
 * a unit direction -> the point on the head surface (k scales it: hair is a little bigger than the skull). y runs from -1 at the chin to +1 at the crown; the face looks down +z.
 * Masculine: a boxy skull and a square lower face (a wide jaw that stays wide to a flat, forward chin), a heavy brow ridge over deep-set eyes, a flat sloping forehead, a thick neck below (bodyloft).
 * Feminine: a rounder skull, a tall smooth forehead with no brow ridge, full cheeks, a narrow jaw that tapers to a small pointed chin.
 */
export function headPoint(u: THREE.Vector3, k = 1, _n = 3.2, out = v3()) {
  const F = curSex === 'f', low = sm(0.15, -0.15, u.y), n = F ? 2.7 - 0.35 * low : 3.0 + 1.35 * low;
  const s = (Math.abs(u.x) ** n + Math.abs(u.y) ** n + Math.abs(u.z) ** n) ** (1 / n) || 1, p = out.copy(u).divideScalar(s);
  const lo = sm(0.2, -1, p.y), fr = sm(-0.05, 0.3, p.z);   // lo: 0 above the cheekbones, 1 at the chin; fr: the front of the face
  if (F) {
    p.x *= (1 - 0.22 * lo - 0.3 * sm(-0.35, -1, p.y)) * (1 + 0.045 * bump(p.y, -0.05, 0.3)) * (1 - 0.05 * sm(0.4, 1, p.y));
    p.z *= p.z > 0 ? 0.95 - 0.04 * lo + 0.045 * sm(-0.55, -1, p.y) * fr : 1 - 0.14 * lo;
    p.y *= 1 + 0.0 * lo;
  } else {
    p.x *= (1 - 0.11 * lo - 0.12 * sm(-0.65, -1, p.y)) * (1 - 0.04 * sm(0.45, 1, p.y));
    p.z *= p.z > 0 ? (0.95 - 0.02 * lo) * (1 + 0.075 * bump(p.y, 0.44, 0.17) * (1 - 0.35 * Math.abs(p.x)) + 0.05 * sm(-0.55, -1, p.y) * fr - 0.05 * sm(0.55, 1, p.y)) : 1 - 0.1 * lo;
  }
  return out.set(p.x * HEAD.hx * k, HEAD.cy + p.y * HEAD.hy * k, p.z * HEAD.hz * k);
}
function shaped(fn: (u: THREE.Vector3) => THREE.Vector3, w = 40, h = 28) {
  let g: THREE.BufferGeometry = new THREE.SphereGeometry(1, w, h); const pos = g.getAttribute('position'), u = v3();
  for (let i = 0; i < pos.count; i++) { u.fromBufferAttribute(pos, i); const p = fn(u); pos.setXYZ(i, p.x, p.y, p.z); }
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
  // the cut-off band collapses onto one ring: drop the zero-area triangles it leaves (their normals ruin the outline)
  const ix = g.getIndex()!, keep: number[] = [];
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if (a !== b && b !== c && a !== c) keep.push(a, b, c); }
  g.setIndex(keep); g.computeVertexNormals(); return g;
}
export const skullGeo = (k = 1) => shaped((u) => headPoint(u, k));
/** the hair cap: the head's shape a little bigger, cut off along a hairline that is high at the front, lower at the temples, lowest at the back (heights in -1..1 of the skull) */
export function capGeo(front: number, side: number, back: number, k: number, up = 1) {
  return shaped((u) => {
    const phi = Math.atan2(u.x, u.z), c = Math.cos(phi), line = c >= 0 ? side + (front - side) * c ** 1.4 : side + (back - side) * -c;
    if (u.y < line) { const r = Math.sqrt(Math.max(1e-6, 1 - line * line)), h = Math.hypot(u.x, u.z) || 1e-6; u.set((u.x * r) / h, line, (u.z * r) / h); }
    const p = headPoint(u, 1.004 + (k - 1.004) * sm(line, line + 0.3, u.y)); p.y = HEAD.cy + (p.y - HEAD.cy) * up; return p;
  }, 44, 30);
}
const rbox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r);
const capsule = (r: number, len: number) => { const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10); g.translate(0, len / 2, 0); return g; };

export interface Mats { skin: THREE.Material; hair: THREE.Material; mouth: THREE.Material; white: THREE.Material; iris: THREE.MeshToonMaterial; dark: THREE.Material }
export const faceMats = (irisColour: string) => ({ white: toon({ color: '#f7f2ea', spec: 0.1 }), iris: toon({ color: irisColour, spec: 0.3 }), dark: toon({ color: '#14121a', spec: 0.1 }) });

/** the face: skull, ears, nose, eyes (white, iris, pupil), brows and mouth, all placed on the surface wherever it is. `refit` re-sculpts the skull for the current head shape (setHeadSex) and puts every feature back on it */
export function buildFace(part: PartFn, M: Mats, head: THREE.Group, reshape?: (m: THREE.Mesh, g: THREE.BufferGeometry) => void) {
  let geo = skullGeo(1); const skull = part(geo, M.skin, head); const probe = new THREE.Mesh(geo), rc = new THREE.Raycaster();
  /** where a ray along -z through (x, y) meets the face: its z and the surface normal */
  const front = (x: number, y: number) => { rc.set(v3(x, y, 0.6), v3(0, 0, -1)); const h = rc.intersectObject(probe)[0]; return h ? { z: h.point.z, n: (h.face?.normal ?? v3(0, 0, 1)).clone() } : { z: 0.14, n: v3(0, 0, 1) }; };
  const ears = [-1, 1].map((s) => { const ear = part(new THREE.SphereGeometry(0.036, 14, 10), M.skin, head, false); ear.scale.set(0.5, 1.15, 0.8); ear.position.set(s * 0.149, 0.168, -0.004); ear.rotation.y = s * 0.25; return ear; });
  const nose = part(new THREE.SphereGeometry(0.03, 14, 10), M.skin, head, false);
  const bridge = part(capsule(0.014, 0.07), M.skin, head, false);
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group(); head.add(g);
    const w = part(new THREE.SphereGeometry(1, 14, 10), M.white, g, false); w.scale.set(0.033, 0.039, 0.011); w.castShadow = false;
    const i = part(new THREE.SphereGeometry(1, 14, 10), M.iris, g, false); i.scale.set(0.02, 0.026, 0.011); i.position.set(s * -0.002, -0.001, 0.006); i.castShadow = false;
    const p = part(new THREE.SphereGeometry(1, 12, 8), M.dark, g, false); p.scale.set(0.01, 0.014, 0.01); p.position.set(s * -0.002, -0.001, 0.011); p.castShadow = false;
    return g;
  });
  const brows = [-1, 1].map((s) => part(rbox(0.066, 0.017, 0.02, 0.007), M.hair, head, false));
  const mouth = part(new THREE.TorusGeometry(0.036, 0.009, 6, 14, Math.PI), M.mouth, head, false);
  const place = () => {
    const F = curSex === 'f', nz = front(0, F ? 0.152 : 0.148);
    nose.position.set(0, F ? 0.152 : 0.146, nz.z + 0.008); bridge.position.set(0, F ? 0.158 : 0.156, nz.z - 0.002);
    [-1, 1].forEach((s, i) => { const x = s * (F ? 0.06 : 0.063), y = F ? 0.202 : 0.196, f = front(x, y), g = eyes[i]; g.position.set(x, y, f.z + 0.002); g.quaternion.setFromUnitVectors(v3(0, 0, 1), f.n); brows[i].position.set(s * 0.062, 0.245, front(s * 0.062, 0.245).z + 0.004); });
    mouth.position.set(0, F ? 0.097 : 0.093, front(0, F ? 0.097 : 0.093).z + 0.003);
  };
  place();
  const refit = () => { geo = skullGeo(1); if (reshape) reshape(skull, geo); else { skull.geometry.dispose(); skull.geometry = geo; } probe.geometry = geo; place(); };
  return { skull, eyes, brows, mouth, nose, bridge, ears, front, refit };
}

/** the goggles' lenses sit on the forehead; this returns the hair-surface z at a height, whatever the style */
export function hairFrontZ(x: number, y: number) {
  const geo = skullGeo(1.1), m = new THREE.Mesh(geo), rc = new THREE.Raycaster(); rc.set(v3(x, y, 0.6), v3(0, 0, -1)); const h = rc.intersectObject(m)[0]; geo.dispose(); return h ? h.point.z : 0.12;
}

/** the z of the face surface at (x, y), for placing facial hair and other face details; cached */
const probes: Partial<Record<'m' | 'f', THREE.Mesh>> = {}; const caster = new THREE.Raycaster();
export function faceZ(x: number, y: number, k = 1) {
  const probe = (probes[curSex] ??= new THREE.Mesh(skullGeo(1))); caster.set(v3(x, y, 0.6), v3(0, 0, -1)); const h = caster.intersectObject(probe)[0]; return (h ? h.point.z : 0.12) * k;
}
