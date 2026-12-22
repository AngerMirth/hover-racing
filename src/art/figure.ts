import * as THREE from 'three';
import { characterOutline, outlineHull, toon } from './toon.ts';
import { canvas } from './kit.ts';
import { MECHANIC_LOOK, type Look, type Mood } from './mechanic.ts';
import type { Gesture } from './life.ts';
import { buildFace, faceMats, faceZ, hairFrontZ, setHeadSex, type BeardStyle, type Build, type HairStyle } from './people.ts';
import { compose, DEFAULT_WEAR, MECH, SKIN, skirtR, skirtHemY, wearFor, type Pal, type Wear, type Skirt } from './wardrobe.ts';
import { ik, STAND_HIP, HIP_Z, ANKLE_Z, ANKLE_Y } from './pose.ts';
import { walkPose, idlePose, hipJoint, blend, TAU, type Pelvis } from './gait.ts';
export { ik, STAND_HIP };
import { capsuleProfile, chestGeo, paintTexture, tube, type PartSpec } from './dress.ts';
import { buildBeard, buildHair, glowColour, hairGlow, hairTexture, shadeColour } from './hair.ts';

/**
 * The lead mechanic as a 3D character: the same person as the 2D rig (same palette, shoulder-length dark hair, goggles pushed up, headset round the neck, yellow epaulettes),
 * built from toon primitives with inked outlines, so she belongs to the same world as the cars. Joints are solved with two-bone IK (arms in the torso's frame, legs in the
 * body's frame), so a hand can be sent to a point in the room, and feet plant while walking. She faces +z in her own space; the room positions and turns her.
 */
type V = THREE.Vector3;
const Y = new THREE.Vector3(0, 1, 0), v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

/** Two-bone IK: from `root` to `target` with bone lengths a and b, the middle joint bending toward `pole`. */
export type ArmKind = 'rest' | 'cross' | 'hip' | 'tablet' | 'tool' | 'lap' | 'sprawl' | 'headhand' | 'face' | 'wash' | 'keys' | 'type' | 'bar' | 'paint' | 'warm' | 'drink' | 'up' | 'stir' | 'reach';
export type ArmGoal = { kind: ArmKind } | { kind: 'world'; at: V };
export interface Frame {
  t: number; dt: number; seed: number;
  /** distance walked per second (0 = standing) and the stride phase, advanced by the room */
  speed: number; phase: number;
  lean: number; armL: ArmGoal; armR: ArmGoal;
  /** a point in the room (world space) she is looking at; null = straight ahead */
  look: V | null; mood: Mood; blink: number; gesture: { name: Gesture; p: number } | null;
  /** home activities: the hip height (sitting), both feet in the avatar's own frame (replaces the stride), and a held can */
  hip?: number; feet?: [V, V]; prop?: 'can' | null;
}

/** `look`: palette (default the lead mechanic); `short`: cropped hair (no shoulder-length locks), for other staff built on the same rig */
/** Cloth: matte (no highlight, a faint rim) with a fine twill weave so a jacket reads as fabric, not plastic. One shared weave texture. */
let weave: THREE.Texture | null = null;
const stubble = (skin: string, hair: string) => '#' + new THREE.Color(skin).lerp(new THREE.Color(hair), 0.42).getHexString();
const cloth = (color: string, spec = 0) => {
  weave ??= (() => { const t = canvas(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const v = ((x + y) / 2) % 4 < 2 ? 0 : 1; c.fillStyle = v ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0)'; c.fillRect(x, y, 2, 2); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 7); return t; })();
  return toon({ color, spec, rim: 0.1, map: weave });
};
export function createMechanic(opts: { look?: Look; short?: boolean; hair?: HairStyle; beard?: BeardStyle; build?: Build; gear?: boolean; wear?: Wear; proxy?: boolean } = {}) {
  const L = opts.look ?? MECHANIC_LOOK, hairStyle: HairStyle = opts.hair ?? (opts.short ? 'side' : 'long'), bd: Required<Build> = { size: 1, shoulders: 1, hips: 1, waist: 1, sex: 'm', ...opts.build };
  const outer = new THREE.Group(), root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); outer.add(root); root.scale.setScalar(bd.size);
  const M = {
    skin: toon({ color: L.skin, spec: 0.02 }), suit: cloth(L.suit), suitD: cloth(L.suitD), hi: cloth(L.hi, 0.12), hair: toon({ color: L.hair, spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(L.hair), emissiveMap: hairGlow() }), hairD: toon({ color: shadeColour(L.hair), spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(shadeColour(L.hair)).multiplyScalar(0.5), emissiveMap: hairGlow() }),
    stub: toon({ color: stubble(L.skin, L.hair), spec: 0, rim: 0 }), boot: toon({ color: '#1d1b26', spec: 0.15 }), dark: toon({ color: '#2a2d38', spec: 0.12 }), eye: toon({ color: '#1b1420', spec: 0 }), lens: toon({ color: '#ffb21e', spec: 0.8 }), mouth: toon({ color: '#7a2f2f', spec: 0 }),
    screen: new THREE.MeshBasicMaterial({ color: '#6fd3ff', toneMapped: false }), steel: toon({ color: '#aab4c4', spec: 0.9 }),
  };
  // worn cloth: one material per body part, its texture painted from the wardrobe (see dress.ts); white so the picture's own colours show
  const cloth2 = (name: string) => { const m = toon({ color: '#ffffff', spec: 0, rim: 0.1 }); m.name = name; return m; };
  const GM = { chest: cloth2('chest'), pelvis: cloth2('pelvis'), belt: cloth2('belt'), upper: cloth2('upper'), fore: cloth2('fore'), thigh: cloth2('thigh'), shin: cloth2('shin'), skirt: cloth2('skirt'), tail: cloth2('tail'), pad: toon({ color: L.skin, spec: 0.05 }), neck: toon({ color: L.skin, spec: 0.02 }), hand: toon({ color: L.skin, spec: 0.02 }), shoe: toon({ color: '#1d1b26', spec: 0.15 }), sole: toon({ color: '#d9d2c4', spec: 0.05 }), hood: cloth2('hood'), scarf: cloth2('scarf') };
  const part = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, ink = true) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); if (ink) { const h = outlineHull([g], characterOutline); if (h) o.add(h); } return o; };
  /** swap a part's shape (and its ink line) for a new one */
  const proxy = !!opts.proxy;
  /** a body part: in proxy mode an invisible stand-in that only carries the rig's pose (person.ts draws the body instead) */
  const bpart = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, ink = true) => { if (!proxy) return part(g, m, parent, ink); const o = new THREE.Mesh(g, m); o.visible = false; parent.add(o); return o; };
  const reshape = (m: THREE.Mesh, g: THREE.BufferGeometry) => { m.geometry.dispose(); m.geometry = g; for (const c of [...m.children]) if ((c as THREE.Mesh).isMesh) { m.remove(c); (c as THREE.Mesh).geometry.dispose(); } const h = proxy ? null : outlineHull([g], characterOutline); if (h) m.add(h); };
  const capsule = (r: number, len: number) => { const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10); g.translate(0, len / 2, 0); return g; };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 18, 14);

  // ---- body
  const pads: THREE.Mesh[] = [], HIP = 0.86, SH = v3(0.2 * bd.shoulders, 0.44, 0), A = 0.29, B = 0.28, T = 0.44, S = 0.43;
  root.add(torso); torso.position.y = HIP;
  const chest = bpart(chestGeo(bd.sex === 'f'), GM.chest, torso); chest.scale.set(bd.shoulders, 1, 0.72); chest.position.y = 0.26;
  const pelvis = bpart(tube(capsuleProfile(0.17, -0.17, 0.17, 10, 0.17), 24), GM.pelvis, torso); pelvis.scale.set(bd.hips, 0.7, 0.75); pelvis.position.y = -0.02;
  const belt = bpart(tube([[0.001, -0.025], [0.165, -0.025], [0.165, 0.025], [0.001, 0.025]], 24), GM.belt, torso, false); belt.scale.set(bd.waist, 1, 0.75); belt.position.y = 0.04;
  // shoulder caps: domes that enclose the arm's joint, so the arm's top never shows through them whichever way it is raised
  for (const s of [-1, 1]) { const pad = bpart(new THREE.SphereGeometry(0.074, 18, 12), GM.pad, torso); pad.scale.set(1.08, 0.82, 1.02); pad.position.set(s * 0.2 * bd.shoulders, 0.452, 0); pads.push(pad); }
  const neck = bpart(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), GM.neck, torso, false); neck.position.y = 0.53;
  const set = part(new THREE.TorusGeometry(0.1, 0.022, 8, 20), M.dark, torso, false); set.rotation.x = Math.PI / 2 - 0.25; set.position.set(0, 0.5, 0.01);
  const cups = [-1, 1].map((s) => { const cup = part(sphere(0.038), M.dark, torso, false); cup.position.set(s * 0.1, 0.49, 0.0); return cup; });

  // ---- head (pivots at the neck); faces +z
  torso.add(head); head.position.y = 0.55; head.scale.setScalar(1.2);
  const mats = { skin: M.skin, hair: M.hair, mouth: M.mouth, ...faceMats(L.iris) };
  setHeadSex(bd.sex);
  const { skull, eyes, brows, mouth, nose, bridge, ears, front: faceAt, refit } = buildFace(part, mats, head, reshape);
  let hairNow: HairStyle = hairStyle, beardNow: BeardStyle = opts.beard ?? 'none', headSexNow = bd.sex;
  let hairG = buildHair(hairNow, part, M.hair, M.hairD, head), beardG = buildBeard(beardNow, part, M.hair, M.stub, head);
  const lashes = eyes.flatMap((g, i) => { const s = i ? 1 : -1; return [0, 1].map((k) => { const l = part(new THREE.BoxGeometry(0.03, 0.007, 0.012), M.dark, g, false); l.position.set(s * (0.027 + k * 0.004), 0.042 + k * 0.006, 0.004); l.rotation.z = -s * (0.45 + k * 0.3); return l; }); });
  // ---- the face by body. Male: a square chin and jaw, a bigger nose, small level eyes under thick low brows, a thin straight mouth. Female: a narrower face, large eyes with a dark upper liner and lashes,
  // thin high arched brows, a small nose and full lips. Everything is shaped from the same skull, so hair and beards fit either face.
  const faceKit = { eye: 1, browY: 0, tilt: 0, mouthX: 1 };
  const liners = eyes.map((g, i) => { const l = part(new THREE.TorusGeometry(0.034, 0.0042, 6, 14, Math.PI), M.dark, g, false); l.scale.set(1, 1.18, 1); l.position.z = 0.0; l.rotation.z = (i ? -1 : 1) * 0.1; l.castShadow = false; return l; });
  const mouthM = new THREE.TorusGeometry(0.039, 0.0072, 6, 14, Math.PI), mouthF = new THREE.TorusGeometry(0.034, 0.0148, 8, 16, Math.PI);
  // polish: catchlights in the eyes (the single biggest 'alive' cue in small stylised characters), a faint blush, light boot soles
  const white = toon({ color: '#ffffff', spec: 0, rim: 0 }), blushM = toon({ color: '#e07a6c', spec: 0, rim: 0 });
  const glints = eyes.flatMap((g, i) => { const s = i ? 1 : -1; const a = part(new THREE.SphereGeometry(1, 8, 6), white, g, false); a.scale.set(0.0075, 0.0095, 0.006); a.position.set(s * -0.002 + 0.008, 0.012, 0.0145); a.castShadow = false; return [a]; });
  const blush = [-1, 1].map((s) => { const b = part(new THREE.SphereGeometry(1, 10, 8), blushM, head, false); b.scale.set(0.026, 0.014, 0.006); b.position.set(s * 0.088, 0.128, faceZ(s * 0.088, 0.128) - 0.002); b.rotation.y = s * 0.55; b.userData.s = s; b.castShadow = false; return b; });
  // goggles pushed up on the forehead and a headset round the neck: the mechanic and the staff wear them, a person at home does not
  const gearBits: THREE.Object3D[] = [set, ...cups];
  { const strap = part(new THREE.TorusGeometry(0.17, 0.012, 6, 24), M.dark, head, false); strap.rotation.x = Math.PI / 2 + 0.2; strap.position.set(0, 0.262, -0.02); strap.scale.set(1, 1.05, 1); gearBits.push(strap);
    for (const s of [-1, 1]) { const lens = part(new THREE.CylinderGeometry(0.046, 0.046, 0.024, 14), M.lens, head); lens.position.set(s * 0.058, 0.305, hairFrontZ(s * 0.058, 0.305) - 0.004); lens.rotation.x = 1.0; const rim = part(new THREE.TorusGeometry(0.047, 0.01, 6, 14), M.dark, head, false); rim.position.copy(lens.position); rim.rotation.x = 1.0 + Math.PI / 2; gearBits.push(lens, rim); } }
  for (const o of gearBits) o.visible = opts.gear !== false;

  // ---- limbs: meshes positioned from the solved joints each frame
  const limbG = (r: number, len: number, right: boolean) => tube(capsuleProfile(r, 0, len, 7, r), 16, right);
  /** a limb with its top `from` cut away (an open end), keeping the same picture rows, so the painted cloth still lines up. Used for thighs hidden under a skirt or coat. */
  const trimmedLimbG = (r: number, len: number, right: boolean, from: number) => {
    const rAt = (y: number) => (y < r ? Math.sqrt(Math.max(0, r * r - (r - y) ** 2)) : y > len - r ? Math.sqrt(Math.max(0, r * r - (y - (len - r)) ** 2)) : r);
    const prof: [number, number][] = [[rAt(from), from], ...capsuleProfile(r, 0, len, 7, r).filter(([, y]) => y > from + 1e-4)];
    return tube(prof, 16, right, [0, len]);
  };
  const arms = [-1, 1].map((s) => ({ s, up: bpart(limbG(0.052, A, s < 0), GM.upper, torso), fo: bpart(limbG(0.046, B, s < 0), GM.fore, torso), hand: bpart(sphere(0.05), GM.hand, torso) }));
  const legs = [-1, 1].map((s) => ({ s, th: bpart(limbG(0.078, T, s < 0), GM.thigh, root), sh: bpart(limbG(0.066, S, s < 0), GM.shin, root), foot: part(new THREE.BoxGeometry(0.1, 0.075, 0.25), GM.shoe, root) }));
  for (const l of legs) { const so = part(new THREE.BoxGeometry(0.108, 0.022, 0.262), GM.sole, l.foot, false); so.position.y = -0.034; so.castShadow = false; }
  // held things
  const tablet = new THREE.Group(); tablet.visible = false; torso.add(tablet);
  part(new THREE.BoxGeometry(0.17, 0.23, 0.02), M.dark, tablet); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.19), M.screen); scr.position.z = 0.0115; tablet.add(scr);
  const can = part(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 10), toon({ color: '#d84a3a', spec: 0.6 }), torso); can.visible = false;
  const spanner = new THREE.Group(); spanner.visible = false; torso.add(spanner);
  const handle = part(new THREE.BoxGeometry(0.03, 0.26, 0.02), M.steel, spanner); handle.position.y = 0.05; const jaw = part(new THREE.TorusGeometry(0.04, 0.014, 6, 12, Math.PI * 1.5), M.steel, spanner); jaw.position.y = 0.2;

  const place = (m: THREE.Object3D, from: V, to: V) => { m.position.copy(from); m.quaternion.setFromUnitVectors(Y, to.clone().sub(from).normalize()); };
  /** place a limb along from->to with its painted "outward" side (azimuth 0) turned away from the body, whichever way the limb points */
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), bm = new THREE.Matrix4();
  const placeO = (m: THREE.Object3D, from: V, to: V, side: number, lift = 0.5) => { by.copy(to).sub(from).normalize(); bz.set(side, lift, 0); bz.addScaledVector(by, -bz.dot(by)); if (bz.lengthSq() < 1e-4) { bz.set(0, 0, 1); bz.addScaledVector(by, -bz.dot(by)); } bz.normalize(); bx.crossVectors(by, bz); m.position.copy(from); m.quaternion.setFromRotationMatrix(bm.makeBasis(bx, by, bz)); };
  const legJ: { hip: V; mid: V; end: V }[] = [];
  const goalPoint = (g: ArmGoal, s: number, f: Frame): { p: V; pole: V } => {
    const t = f.t * 2.3 + s;
    switch (g.kind) {
      case 'cross': return { p: v3(-s * 0.1, 0.19 - 0.03 * s, 0.21), pole: v3(s * 0.6, -1, 0.3) };
      case 'hip': return { p: v3(s * 0.225, 0.02, 0.05), pole: v3(s, -0.25, -0.6) };
      case 'tablet': return s > 0 ? { p: v3(0.1, 0.12, 0.29), pole: v3(0.5, -1, 0.2) } : { p: v3(-0.02 + Math.sin(t * 1.7) * 0.03, 0.17 + Math.cos(t * 2.1) * 0.025, 0.31), pole: v3(-0.5, -1, 0.3) };
      case 'tool': return s < 0 ? { p: v3(-0.06, 0.12, 0.38 + Math.sin(t * 2.6) * 0.03), pole: v3(-0.6, -1, 0.2) } : { p: v3(0.06, 0.16, 0.36), pole: v3(0.6, -1, 0.2) };
      case 'lap': return { p: v3(s * 0.17, -0.02, 0.24), pole: v3(s * 0.6, -0.2, -0.6) };
      case 'sprawl': return { p: v3(s * 0.46, 0.28, -0.1), pole: v3(s * 0.2, -1, 0.1) };
      case 'headhand': return { p: v3(s * 0.1, 0.62, -0.1), pole: v3(s, 0.2, -0.4) };
      case 'face': return { p: v3(s * 0.06, 0.58, 0.17), pole: v3(s * 0.9, -0.4, -0.3) };
      case 'wash': return { p: v3(s * 0.08 + Math.sin(t * 2.4 + s) * 0.025, 0.1, 0.3 + Math.cos(t * 2.4) * 0.03), pole: v3(s * 0.6, -1, -0.2) };
      case 'keys': return { p: v3(s * 0.12, 0.12 + Math.max(0, Math.sin(t * 2.6 + s * 2)) * 0.04, 0.38), pole: v3(s * 0.5, -1, 0) };
      case 'type': return { p: v3(s * 0.1, 0.09 + Math.max(0, Math.sin(t * 3.4 + s * 3)) * 0.025, 0.3), pole: v3(s * 0.5, -1, -0.1) };
      case 'bar': return { p: v3(s * 0.2, 0.17, 0.42), pole: v3(s * 0.6, -1, 0.1) };
      case 'paint': return s < 0 ? { p: v3(-0.04 + Math.sin(t * 0.6) * 0.1, 0.38 + Math.cos(t * 0.8) * 0.08, 0.5), pole: v3(-0.6, -1, 0.1) } : { p: v3(s * 0.225, 0.02, 0.05), pole: v3(s, -0.25, -0.6) };
      case 'warm': return { p: v3(s * 0.16, 0.3, 0.46), pole: v3(s * 0.8, -0.5, 0) };
      case 'drink': return s < 0 ? { p: v3(-0.02, 0.56, 0.2), pole: v3(-0.8, -0.2, -0.4) } : { p: v3(s * 0.235, -0.1, 0.02), pole: v3(s * 0.3, -1, -0.4) };
      case 'up': return { p: v3(s * 0.1 + Math.sin(t * 2.2 + s) * 0.03, 0.65, 0.02), pole: v3(s, 0.1, -0.3) };
      case 'stir': return s < 0 ? { p: v3(-0.05 + Math.sin(t * 1.3) * 0.06, 0.1, 0.4 + Math.cos(t * 1.3) * 0.06), pole: v3(-0.6, -1, 0.2) } : { p: v3(s * 0.225, 0.02, 0.05), pole: v3(s, -0.25, -0.6) };
      case 'reach': return { p: v3(s * 0.08, 0.2, 0.48), pole: v3(s * 0.6, -1, 0) };
      case 'world': return { p: torso.worldToLocal(g.at.clone()), pole: v3(s * 0.7, -1, -0.2) };
      default: return { p: v3(s * 0.232, -0.12, 0.035), pole: v3(s * 0.3, -1, -0.4) };
    }
  };

  const pelNow: Pelvis = { x: 0, y: STAND_HIP, yaw: 0, roll: 0 }; let hy = 0, hp = 0, hr = 0, lean = 0, chestFemale = bd.sex === 'f'; const fitNow = { chest: 1, arm: 1, leg: 1, hips: 1 }; let shoeNow = { col: '#1d1b26', sole: '#d9d2c4', h: 'low', w: 1, hgt: 1, len: 1 } as { col: string; sole: string; h: string; w: number; hgt: number; len: number }; const tone = { skin: L.skin, hair: L.hair };
  const hips = [v3(-0.095 * bd.hips, 0, HIP_Z), v3(0.095 * bd.hips, 0, HIP_Z)];
  const regrow = () => {
    setHeadSex(bd.sex);
    for (const g of [hairG, beardG]) { head.remove(g); g.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); }
    hairG = buildHair(hairNow, part, M.hair, M.hairD, head); beardG = buildBeard(beardNow, part, M.hair, M.stub, head);
  };
  /** the frame: size, shoulder, hip and waist width, and for a female body the bust, lashes, softer brows, a slightly smaller head and fuller lips */
  const applyBuild = (skirts = true) => {
    const f = bd.sex === 'f';
    if (bd.sex !== headSexNow) { // a different sex is a differently sculpted head: re-shape the skull, put the face back on it, and regrow the hair and beard to fit
      headSexNow = bd.sex; setHeadSex(bd.sex); refit(); regrow(); for (const b of blush) { const s = b.userData.s as number; b.position.z = faceZ(s * 0.088, 0.128) - 0.002; }
    }
    root.scale.setScalar(bd.size); if (f !== chestFemale) { chestFemale = f; reshape(chest, chestGeo(f)); } chest.scale.x = bd.shoulders * fitNow.chest; pelvis.scale.x = bd.hips * fitNow.hips; belt.scale.x = bd.waist * fitNow.hips; if (skirts && (skirtMesh || tailMesh)) buildSkirts(); SH.x = 0.2 * bd.shoulders;
    pads.forEach((q, i) => { q.position.x = (i ? 1 : -1) * 0.2 * bd.shoulders; }); hips[0].x = -0.095 * bd.hips; hips[1].x = 0.095 * bd.hips;
    lashes.forEach((l) => { l.visible = f; }); for (const l of liners) l.visible = f; for (const b of blush) b.scale.set(f ? 0.028 : 0.017, f ? 0.015 : 0.009, 0.006);
    brows.forEach((b) => { b.scale.set(f ? 0.86 : 1.15, f ? 0.5 : 1.35, f ? 0.8 : 1.3); }); Object.assign(faceKit, f ? { eye: 1.2, browY: 0.016, tilt: -0.2, mouthX: 1 } : { eye: 0.88, browY: -0.008, tilt: 0.08, mouthX: 0.9 });
    lashes.forEach((l) => l.scale.set(1.35, 1.25, 1)); ears.forEach((e) => e.scale.set(0.5 * (f ? 0.85 : 1.08), 1.15 * (f ? 0.85 : 1.08), 0.8));
    nose.scale.set(f ? 0.6 : 0.95, f ? 0.88 : 1.2, f ? 0.85 : 1.25); bridge.scale.set(f ? 0.65 : 1.15, f ? 0.8 : 1.2, f ? 0.7 : 1.2); for (const e of eyes) e.children[1].scale.set(f ? 0.023 : 0.018, f ? 0.031 : 0.023, 0.011);
    const mg = f ? mouthF : mouthM; if (mouth.geometry !== mg) mouth.geometry = mg; head.scale.set(f ? 1.09 : 1.23, f ? 1.15 : 1.2, f ? 1.14 : 1.2); M.mouth.color.set(f ? '#b8465a' : '#6e2a2a');
  };
  // ---- clothes: compose the outfit (wardrobe.ts), paint each part's texture (dress.ts), shape the few extras (skirt, coat tail, hood, scarf), tint the small parts
  const SPEC: Record<string, PartSpec> = {
    chest: { zone: 'torso', y0: -0.055, y1: 0.575, w: 256, h: 160, rad: 0.17 }, pelvis: { zone: 'torso', y0: -0.139, y1: 0.099, w: 192, h: 72, rad: 0.17 }, belt: { zone: 'torso', y0: 0.015, y1: 0.065, w: 128, h: 16, rad: 0.165 },
    upper: { zone: 'arm', y0: 0, y1: A, w: 64, h: 96, rad: 0.052 }, fore: { zone: 'arm', y0: A, y1: A + B, w: 64, h: 96, rad: 0.046 }, thigh: { zone: 'leg', y0: 0, y1: T, w: 96, h: 112, rad: 0.078 }, shin: { zone: 'leg', y0: T, y1: T + S, w: 96, h: 112, rad: 0.066 },
    skirt: { zone: 'skirt', y0: -0.95, y1: 0.09, w: 256, h: 128, rad: 0.2 },
  };
  const hood = part(new THREE.SphereGeometry(0.1, 14, 10), GM.hood, torso); hood.scale.set(1.5, 0.9, 0.95); hood.position.set(0, 0.5, -0.095); // a bunched cowl that sits on the shoulders behind the neck
  const scarfRing = part(new THREE.TorusGeometry(0.09, 0.04, 8, 20), GM.scarf, torso); scarfRing.rotation.x = Math.PI / 2 - 0.12; scarfRing.position.set(0, 0.5, 0.005);
  const scarfEnd = part(new THREE.BoxGeometry(0.07, 0.27, 0.034), GM.scarf, torso); scarfEnd.position.set(0.06, 0.37, 0.108); scarfEnd.rotation.z = 0.08;
  let skirtMesh: THREE.Mesh | null = null, tailMesh: THREE.Mesh | null = null, wished: Wear = opts.wear ?? DEFAULT_WEAR, wearing: Wear = wearFor(wished, bd.sex), custom: Pal = { ...MECH, a: L.suit, b: L.suitD, c: L.hi }, dressed = compose(wearing, custom);
  /** A skirt or coat tail. It starts snug on the waist (where it must meet the body, with no gap), follows the hips, then opens out to the hem; below the hips it is also pushed slightly forward
   * and widened front to back, so a swinging thigh (walking, sitting down) stays inside the cloth. The standing knees are nearly straight (STAND_HIP), so little room is needed. `out` keeps a coat's tail just outside a skirt. */
  const skirtGeo = (hemY: number, flare: number, inner?: { hemY: number; flare: number }, out = 0, r0 = 0.17) => {
    const rAt = (y: number) => { let r = skirtR(y, hemY, flare, r0); if (inner) r = Math.max(r, skirtR(y, inner.hemY, inner.flare) + 0.012); return r + out; };
    const prof: [number, number][] = []; for (let i = 12; i >= 0; i--) { const y = 0.075 + (hemY - 0.075) * (i / 12); prof.push([rAt(y), y]); }
    const g = tube(prof, 28, false, [-0.95, 0.09]), pos = g.attributes.position as THREE.BufferAttribute, sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    const wx = 0.162 * bd.shoulders * fitNow.chest + 0.01 + out, wz = 0.119 * fitNow.chest + 0.008 + out, hx = 0.1675 * bd.hips * fitNow.hips + 0.012 + out, hz = 0.126 + 0.01 + out;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z) || 1, d = 0.075 - y, a = sm(d / 0.075), s = sm((d - 0.075) / 0.25);
      const bx = wx + (hx - wx) * a, bz = wz + (hz - wz) * a, rx = bx + (Math.max(bx, rAt(y) * bd.hips) - bx) * s, rz = bz + (rAt(y) * 1.08 - bz) * s;
      pos.setXYZ(i, (x / r) * rx, y, (z / r) * rz + 0.03 * s);
    }
    g.computeVertexNormals(); const n = g.attributes.normal as THREE.BufferAttribute, per = 13, cols = 28;
    for (let j = 0; j < per; j++) { const a = j, b = cols * per + j, nx = (n.getX(a) + n.getX(b)) / 2, ny = (n.getY(a) + n.getY(b)) / 2, nz = (n.getZ(a) + n.getZ(b)) / 2; n.setXYZ(a, nx, ny, nz); n.setXYZ(b, nx, ny, nz); }
    return g;
  };
  const tex = (name: keyof typeof GM, ops: typeof dressed.torso, skin: string) => { const m = GM[name] as THREE.MeshToonMaterial; m.map?.dispose(); m.map = paintTexture(SPEC[name === 'tail' ? 'skirt' : name], ops, skin); m.color.set('#ffffff'); m.needsUpdate = true; };
  const fabric = (ops: typeof dressed.torso, z: string) => { let f = ''; for (const o of ops) if (o.z === z && o.k === 'band' && o.fab) f = o.fab; return f === 'leather' ? 0.3 : f === 'nylon' ? 0.22 : 0; };
  /** Under a skirt or coat the top of each thigh cannot be seen, so it is not drawn (nothing to poke through the cloth): from `thighFrom` down the leg. Sitting needs the whole thigh. */
  let thighFrom = 0, thighTrim = true;
  const setThigh = (trim: boolean, force = false) => { if (!force && trim === thighTrim) return; thighTrim = trim; for (const l of legs) reshape(l.th, trim && thighFrom > 0 ? trimmedLimbG(0.078, T, l.s < 0, thighFrom) : limbG(0.078, T, l.s < 0)); };
  /** the skirt and a coat's tail: rebuilt whenever the outfit or the frame changes, because they are shaped to the waist and hips */
  const buildSkirts = () => {
    const d = dressed, skin = tone.skin;
    for (const m of [skirtMesh, tailMesh]) if (m) { torso.remove(m); m.geometry.dispose(); m.traverse((c) => { if ((c as THREE.Mesh).isMesh && c !== m) (c as THREE.Mesh).geometry.dispose(); }); }
    skirtMesh = tailMesh = null; { const cover = Math.min(d.skirt ? skirtHemY(d.skirt, false) : 0, d.tail ? skirtHemY(d.tail, true) : 0), depth = -cover - 0.02; thighFrom = depth < 0.14 ? 0 : Math.min(T - 0.04, depth - 0.07); setThigh(thighTrim, true); }
    const sk: Skirt | null = d.skirt, tl: Skirt | null = d.tail, skHem = sk ? skirtHemY(sk, false) : 0, mkSk = (g: THREE.BufferGeometry, m: THREE.Material) => bpart(g, m, torso);
    if (sk) { skirtMesh = mkSk(skirtGeo(skHem, sk.flare), GM.skirt); tex('skirt', sk.ops, skin); (GM.skirt as THREE.MeshToonMaterial).color.set('#ffffff'); }
    if (tl) { tailMesh = mkSk(skirtGeo(skirtHemY(tl, true), tl.flare, sk ? { hemY: skHem, flare: sk.flare } : undefined, 0.012, 0.145), GM.tail); tex('tail', tl.ops, skin); }
  };
  const applyDress = () => {
    const d = (dressed = compose(wearing, custom)), skin = tone.skin;
    for (const k of ['chest', 'pelvis', 'upper', 'fore', 'thigh', 'shin'] as const) { tex(k, k === 'upper' || k === 'fore' ? d.arm : k === 'thigh' || k === 'shin' ? d.leg : d.torso, skin) }
    const beltOps = [{ z: 'torso', k: 'band', y0: 0.015, y1: 0.065, col: d.belt?.col ?? '#2a2d38' }, { z: 'torso', k: 'band', y0: 0.02, y1: 0.06, col: '#c9ced8', az: 0, hw: 9 }, { z: 'torso', k: 'band', y0: 0.03, y1: 0.05, col: d.belt?.col ?? '#2a2d38', az: 0, hw: 5 }] as typeof d.torso;
    tex('belt', beltOps, skin); belt.visible = !!d.belt;
    // neck, shoulders, hands, shoes
    GM.neck.color.set(d.neck === SKIN ? skin : d.neck); GM.pad.color.set(d.pad === SKIN ? skin : d.pad); for (const q of pads) q.scale.set(d.pad === SKIN ? 0.8 : 0.96, d.pad === SKIN ? 0.7 : 0.8, d.pad === SKIN ? 0.8 : 0.96); GM.hand.color.set(d.glove ?? skin);
    GM.shoe.color.set(d.shoe.col); GM.sole.color.set(d.shoe.sole); shoeNow = d.shoe; for (const l of legs) l.foot.scale.set(d.shoe.w, d.shoe.hgt, d.shoe.len);
    // fit: how roomy the clothes are
    Object.assign(fitNow, d.fit); applyBuild(false);
    for (const a of arms) { a.up.scale.set(d.fit.arm, 1, d.fit.arm); a.fo.scale.set(d.fit.arm, 1, d.fit.arm); } for (const l of legs) { l.th.scale.set(d.fit.leg, 1, d.fit.leg); l.sh.scale.set(d.fit.leg, 1, d.fit.leg); }
    buildSkirts();
    hood.visible = !!d.hood; if (d.hood) GM.hood.color.set(d.hood); scarfRing.visible = scarfEnd.visible = !!d.scarf; if (d.scarf) GM.scarf.color.set(d.scarf);
    (GM.hood as THREE.MeshToonMaterial).map = null; (GM.scarf as THREE.MeshToonMaterial).map = null;
  };
  applyDress();
  // ---- detail levels. 'high' is the whole model (the player up close, the mechanic in a close shot); 'low' drops what cannot be seen from across a room: lashes, pupils, ears,
  // the nose bridge, and the ink lines round hands, cuffs and shoulder caps (the big shapes keep theirs, so the character still reads as the same inked figure).
  // Tiny parts never cast a shadow at either level: a hand's shadow is not seen.
  const fine: THREE.Object3D[] = [...lashes as THREE.Object3D[], ...glints, ...blush, ...eyes.map((g) => g.children[2])], fineInk: THREE.Object3D[] = [];
  head.traverse((o) => { if (o !== head && (o as THREE.Mesh).isMesh && !(o as THREE.Mesh).userData.hairPiece) { const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); if (g.boundingSphere!.radius * o.scale.x * 1.1 < 0.06 && o.parent === head) fine.push(o); } });
  for (const o of [...arms.flatMap((a) => [a.hand]), ...pads, ...cups]) { const h = o.children.find((c) => (c as THREE.Mesh).isMesh); if (h) fineInk.push(h); }
  outer.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) { m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.065) m.castShadow = false; } });
  let detail: 'high' | 'low' = 'high';
  const setDetail = (d: 'high' | 'low') => { if (d === detail) return; detail = d; const on = d === 'high'; for (const o of fine) o.visible = on && !((lashes as THREE.Object3D[]).includes(o) && bd.sex !== 'f'); for (const o of fineInk) o.visible = on; };
  return {
    group: outer, get size() { return bd.size; },
    /** change the frame live (creator): size, shoulder and hip width */
    setBuild(b: Build) { const was = bd.sex; Object.assign(bd, { size: 1, shoulders: 1, hips: 1, waist: 1, sex: 'm' }, b); applyBuild(); if (bd.sex !== was) { wearing = wearFor(wished, bd.sex); applyDress(); } if (detail === 'low') { detail = 'high'; setDetail('low'); } },
    /** change the clothes: jacket and trousers */
    /** put on an outfit (wardrobe.ts); `mech` colourways use `look` palette: jacket, trousers and trim colours */
    dress(w: Wear, pal?: Partial<Pal>) { wished = w; wearing = wearFor(w, bd.sex); if (pal) custom = { ...custom, ...pal }; applyDress(); },
    get wearing() { return wearing; },
    /** the work clothes in other colours (staff palettes; the old outfit swap) */
    recolour(suit: string, suitD: string) { custom = { ...custom, a: suit, b: suitD }; applyDress(); },
    /** change the person: hair style and colour, skin, eye colour (a character creator or a trip to the salon) */
    restyle(o: { hair?: HairStyle; hairColour?: string; beard?: BeardStyle; skin?: string; iris?: string }) {
      if (o.hairColour) tone.hair = o.hairColour; let skinChanged = false; if (o.skin && o.skin !== tone.skin) skinChanged = true; if (o.skin) tone.skin = o.skin; M.stub.color.set(stubble(tone.skin, tone.hair)); if (skinChanged) applyDress();
      if (o.beard !== undefined) { beardNow = o.beard; setHeadSex(bd.sex); head.remove(beardG); beardG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); beardG = buildBeard(o.beard, part, M.hair, M.stub, head); }
      if (o.hairColour) { M.hair.color.set(o.hairColour); M.hairD.color.set(shadeColour(o.hairColour)); (M.hair as THREE.MeshToonMaterial).emissive.copy(glowColour(o.hairColour)); (M.hairD as THREE.MeshToonMaterial).emissive.copy(glowColour(shadeColour(o.hairColour))).multiplyScalar(0.5); } if (o.skin) M.skin.color.set(o.skin); if (o.iris) mats.iris.color.set(o.iris);
      if (o.hair) { hairNow = o.hair; setHeadSex(bd.sex); head.remove(hairG); hairG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); hairG = buildHair(o.hair, part, M.hair, M.hairD, head); }
    },
    head: () => head,
    /** the rig's own parts and numbers, for person.ts (the skinned body copies their poses each frame) */
    rig: { get pelvis() { return pelNow; }, root, torso, legs, arms, pads, legJ, SH, A, B, T, S, GM, get dressed() { return dressed; }, get skin() { return tone.skin; }, get fit() { return fitNow; }, get build() { return bd; }, get skirt() { return skirtMesh; }, get tail() { return tailMesh; }, get thighFrom() { return thighFrom; }, get shoe() { return shoeNow; } },
    /** 'low' for a character far from the camera or one of a crowd; 'high' for the player and close shots */
    setDetail, get detail() { return detail; },
    /** meshes that can be clicked */
    /** the joints in the figure's own frame (+z forward), as last posed: used to check the standing alignment against the plumb line (pose.ts, test/pose.test.ts) */
    joints() { root.updateMatrixWorld(true); const to = (o: THREE.Object3D, p: V) => root.worldToLocal(o.localToWorld(p.clone())), l = legJ[1]; return { crown: to(head, v3(0, 0.34, 0)), ear: to(head, v3(0.149, 0.168, -0.004)), shoulder: to(torso, v3(SH.x, SH.y, 0)), hip: l?.hip.clone(), knee: l?.mid.clone(), ankle: l?.end.clone(), toe: to(legs[1].foot, v3(0, 0, 0.125)), heel: to(legs[1].foot, v3(0, 0, -0.125)) }; },
    hit: [chest, skull, ...legs.map((l) => l.th)] as THREE.Object3D[],
    animate(f: Frame) {
      const k = clamp(f.speed / 1.2, 0, 1), g = f.gesture ? Math.sin(Math.PI * clamp(f.gesture.p, 0, 1)) : 0, gn = f.gesture?.name;
      // ---- the walk (gait.ts): used whenever the person is on their feet (not seated or posed): feet roll heel to toe and stay planted, the pelvis bobs, sways, turns and tilts, the chest turns the other way
      const walkable = !f.feet && f.hip === undefined, bw = walkable ? blend(f.speed) : 0, W = walkable ? walkPose(f.phase / TAU, f.speed) : null, I = walkable ? idlePose(f.t, f.seed) : null;
      const mix = (a: number, b: number) => a + (b - a) * bw, sighDip = gn === 'sigh' ? 0.02 * g : 0;
      const legacyHip = f.hip ?? (STAND_HIP - sighDip);
      let chestYaw = 0, chestRoll = Math.sin(f.t * 0.5 + f.seed) * 0.012;
      if (W && I) { pelNow.x = mix(I.pelvis.x, W.pelvis.x); pelNow.y = mix(I.pelvis.y, W.pelvis.y) - sighDip; pelNow.yaw = mix(I.pelvis.yaw, W.pelvis.yaw); pelNow.roll = mix(I.pelvis.roll, W.pelvis.roll); chestYaw = mix(I.spineYaw, W.spineYaw); chestRoll = mix(I.spineRoll, W.spineRoll); }
      else { pelNow.x = 0; pelNow.y = legacyHip; pelNow.yaw = 0; pelNow.roll = 0; }
      const hipY = pelNow.y;
      root.updateMatrixWorld(true);
      setThigh(!f.feet);
      legs.forEach((l, i) => {
        const hj = W ? hipJoint(pelNow, l.s, 0.095 * bd.hips) : null, hip = hj ? v3(hj.x, hj.y, hj.z) : hips[i].clone().setY(hipY);
        let tx: number, ty: number, tz: number, pitch = 0, yaw = l.s * 0.12;
        if (f.feet) { const q = f.feet[i]; tx = q.x; ty = q.y; tz = q.z; pitch = 0.1; yaw = 0; }
        else if (W) { const q = W.feet[i]; tx = mix(l.s * 0.105, q.x); ty = mix(ANKLE_Y, q.y); tz = mix(ANKLE_Z, q.z); pitch = mix(0, q.pitch); yaw = mix(l.s * 0.12, q.yaw); }
        else { tx = l.s * 0.105; ty = ANKLE_Y; tz = ANKLE_Z; }
        const r = ik(hip, v3(tx, ty, tz), T, S, f.feet ? v3(0, 1, 0.3) : v3(l.s * 0.12, 0.2, 1)); legJ[i] = { hip, mid: r.mid, end: r.end }; placeO(l.th, hip, r.mid, l.s, 0.2); placeO(l.sh, r.mid, r.end, l.s, 0.2);
        // the foot object's origin is 0.06 ahead of the ankle: turn it, then put the ankle back where the leg ends
        l.foot.rotation.set(-pitch, yaw, 0); l.foot.position.set(0, 0, 0.06).applyEuler(l.foot.rotation).add(v3(r.end.x, ty + (shoeNow.hgt - 1) * 0.0375, r.end.z));
      });
      // ---- torso: lean (task and gesture), the walk's turn and tilt, a little breathing
      const wantLean = f.lean + (W ? W.lean * bw : 0) + (gn === 'lean' ? 0.22 * g : 0) + (gn === 'sigh' ? 0.1 * g : 0);
      lean = lerp(lean, wantLean, Math.min(1, f.dt * 6)); torso.position.set(pelNow.x, hipY + 0.02, 0); torso.rotation.set(lean, chestYaw, chestRoll);
      const br = 1 + Math.sin(f.t * 1.6 + f.seed) * 0.012; chest.scale.set(bd.shoulders * fitNow.chest * br, 1, 0.72 * fitNow.chest * br);
      // ---- head: toward the look point (the body turns first; the head finishes the job), plus gestures
      let ty = 0, tp = 0;
      if (f.look) { const lp = head.parent!.worldToLocal(f.look.clone()).sub(head.position); ty = clamp(Math.atan2(lp.x, lp.z), -1.1, 1.1); tp = clamp(-Math.atan2(lp.y - 0.1, Math.hypot(lp.x, lp.z)), -0.5, 0.5); }
      const nodE = gn === 'nod' ? Math.sin(f.gesture!.p * Math.PI * 3) * g : 0;
      const kk = Math.min(1, f.dt * 7); hy = lerp(hy, ty + (gn === 'shake' ? Math.sin(f.gesture!.p * Math.PI * 4) * 0.4 * (1 - f.gesture!.p) : 0), kk); hp = lerp(hp, tp + nodE * 0.28 + (gn === 'lookUp' ? -0.4 * g : 0) + (gn === 'sigh' ? 0.2 * g : 0), kk); hr = lerp(hr, (gn === 'tilt' ? 0.3 * g : 0) + Math.sin(f.t * 0.5 + f.seed) * 0.02, kk);
      head.rotation.set(hp - lean * 0.5 + (W ? W.head.pitch * bw : 0), hy + (W ? W.head.yaw * bw : 0) - (W ? 0 : 0), hr + (W ? W.head.roll * bw : 0));
      // ---- face
      const calm = detail === 'high' && opts.gear === false && f.mood === 'focused'; // the player at home: relaxed brows and a small smile, not the mechanic's work frown
      const cl = 1 - f.blink * 0.9; for (const e of eyes) e.scale.set(faceKit.eye, cl * faceKit.eye, faceKit.eye);
      brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = (f.mood === 'unimpressed' ? 0.28 : f.mood === 'pleased' ? -0.12 : calm ? -0.1 * 0.2 : -0.1) * -s + faceKit.tilt * s; b.position.y = faceKit.browY + (f.mood === 'pleased' ? 0.238 : f.mood === 'unimpressed' ? 0.218 : calm ? 0.232 : 0.225); });
      mouth.rotation.z = f.mood === 'pleased' ? Math.PI : f.mood === 'unimpressed' ? 0 : Math.PI; mouth.scale.set(faceKit.mouthX * (f.mood === 'pleased' ? 1.25 : f.mood === 'unimpressed' ? 0.7 : calm ? 0.8 : 0.55), f.mood === 'focused' && !calm ? 0.2 : calm ? 0.55 : 1, 1); mouth.position.y = f.mood === 'pleased' ? 0.1 : f.mood === 'unimpressed' ? 0.085 : 0.094;
      // ---- arms
      torso.updateMatrixWorld(true);
      const sh = gn === 'shrug' ? 0.05 * g : 0;
      arms.forEach((a, i) => {
        const ag = i ? f.armL : f.armR, goal = goalPoint(ag, a.s, f), sp = SH.clone(); sp.x *= a.s; sp.y += sh;
        // hands that are just hanging swing with the walk: the upper arm swings from the shoulder against the same-side leg, the elbow bends more as the hand goes forward
        if (W && ag.kind === 'rest' && bw > 0) { const w = W.arms[i], ey = SH.y - A * Math.cos(w.flex), ez = A * Math.sin(w.flex), p = v3(sp.x + a.s * (0.022 - 0.03 * Math.max(0, Math.sin(w.flex))), ey - B * Math.cos(w.flex + w.elbow), ez + B * Math.sin(w.flex + w.elbow)); goal.p.lerp(p, bw); goal.pole = goal.pole.clone().lerp(v3(a.s * 0.5, -0.3, -1), bw); }
        const r = ik(sp, goal.p.clone().add(v3(0, sh * 0.5, 0)), A, B, goal.pole); placeO(a.up, sp, r.mid, a.s); placeO(a.fo, r.mid, r.end, a.s); a.hand.position.copy(r.end);
        if (i === 0) { can.visible = f.prop === 'can'; if (can.visible) can.position.copy(r.end).add(v3(0, 0.03, 0.02)); }
        if (i === 1 && f.armL.kind === 'tablet') { tablet.position.copy(r.end).add(v3(0.03, 0.06, 0.05)); tablet.rotation.set(-0.5, -0.2, 0); }
        if (i === 0 && f.armR.kind === 'tool') { spanner.position.copy(r.end); spanner.rotation.set(0.9, 0, 0.5); }
      });
      tablet.visible = f.armL.kind === 'tablet'; spanner.visible = f.armR.kind === 'tool';
    },
  };
}
export type Mechanic = ReturnType<typeof createMechanic>;
