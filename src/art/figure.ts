import * as THREE from 'three';
import { characterOutline, outlineHull, toon } from './toon.ts';
import { canvas } from './kit.ts';
import { MECHANIC_LOOK, type Look, type Mood } from './mechanic.ts';
import type { FaceParams } from './expression.ts';
import type { Gesture } from './life.ts';
import { buildFace, faceMats, faceZ, hairFrontZ, setHeadSex, type BeardStyle, type Build, type HairStyle } from './people.ts';
import { compose, DEFAULT_WEAR, MECH, wearFor, type Pal, type Wear } from './wardrobe.ts';
import { ik, STAND_HIP, HIP_Z, ANKLE_Z, ANKLE_Y } from './pose.ts';
import { walkPose, idlePose, hipJoint, blend, TAU, type Pelvis } from './gait.ts';
export { ik, STAND_HIP };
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
  /** a live expression (the phone): replaces the mood's brows, lids, mouth and adds to the head's angle */
  face?: FaceParams;
  /** home activities: the hip height (sitting), both feet in the avatar's own frame (replaces the stride), and a held can */
  hip?: number; feet?: [V, V]; prop?: 'can' | null;
}

/** `look`: palette (default the lead mechanic); `short`: cropped hair (no shoulder-length locks), for other staff built on the same rig.
 * This is the head, face, hair, gear, held things and the pose rig. It draws no body: limbs are bare joints, and person.ts skins the body onto them. */
const stubble = (skin: string, hair: string) => '#' + new THREE.Color(skin).lerp(new THREE.Color(hair), 0.42).getHexString();
export function createMechanic(opts: { look?: Look; short?: boolean; hair?: HairStyle; beard?: BeardStyle; build?: Build; gear?: boolean; wear?: Wear } = {}) {
  const L = opts.look ?? MECHANIC_LOOK, hairStyle: HairStyle = opts.hair ?? (opts.short ? 'side' : 'long'), bd: Required<Build> = { size: 1, shoulders: 1, hips: 1, waist: 1, sex: 'm', ...opts.build };
  const outer = new THREE.Group(), root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); outer.add(root); root.scale.setScalar(bd.size);
  const M = {
    skin: toon({ color: L.skin, spec: 0.02 }), hair: toon({ color: L.hair, spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(L.hair), emissiveMap: hairGlow() }), hairD: toon({ color: shadeColour(L.hair), spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(shadeColour(L.hair)).multiplyScalar(0.5), emissiveMap: hairGlow() }),
    stub: toon({ color: stubble(L.skin, L.hair), spec: 0, rim: 0 }), dark: toon({ color: '#2a2d38', spec: 0.12 }), eye: toon({ color: '#1b1420', spec: 0 }), lens: toon({ color: '#ffb21e', spec: 0.8 }), mouth: toon({ color: '#7a2f2f', spec: 0 }),
    screen: new THREE.MeshBasicMaterial({ color: '#6fd3ff', toneMapped: false }), steel: toon({ color: '#aab4c4', spec: 0.9 }),
  };
  // the few cloth things the figure still draws itself: shoes, and the hood or scarf (matte, faint rim)
  const soft = () => toon({ color: '#ffffff', spec: 0, rim: 0.1 });
  const GM = { shoe: toon({ color: '#1d1b26', spec: 0.15 }), sole: toon({ color: '#d9d2c4', spec: 0.05 }), hood: soft(), scarf: soft() };
  const part = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, ink = true) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); if (ink) { const h = outlineHull([g], characterOutline); if (h) o.add(h); } return o; };
  /** swap a part's shape (and its ink line) for a new one */
  const reshape = (m: THREE.Mesh, g: THREE.BufferGeometry) => { m.geometry.dispose(); m.geometry = g; for (const c of [...m.children]) if ((c as THREE.Mesh).isMesh) { m.remove(c); (c as THREE.Mesh).geometry.dispose(); } const h = outlineHull([g], characterOutline); if (h) m.add(h); };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 18, 14);

  // ---- body
  const HIP = 0.86, SH = v3(0.2 * bd.shoulders, 0.44, 0), A = 0.29, B = 0.28, T = 0.44, S = 0.43;
  root.add(torso); torso.position.y = HIP;
  const joint = (parent: THREE.Object3D) => { const o = new THREE.Object3D(); parent.add(o); return o; };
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

  // ---- limbs: joints placed from the solved pose each frame (only the feet are drawn here; person.ts draws the rest)
  const arms = [-1, 1].map((s) => ({ s, up: joint(torso), fo: joint(torso), hand: joint(torso) }));
  const legs = [-1, 1].map((s) => ({ s, th: joint(root), sh: joint(root), foot: part(new THREE.BoxGeometry(0.1, 0.075, 0.25), GM.shoe, root) }));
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

  const pelNow: Pelvis = { x: 0, y: STAND_HIP, yaw: 0, roll: 0 }; let hy = 0, hp = 0, hr = 0, lean = 0; const fitNow = { chest: 1, arm: 1, leg: 1, hips: 1 }; let shoeNow = { col: '#1d1b26', sole: '#d9d2c4', h: 'low', w: 1, hgt: 1, len: 1 } as { col: string; sole: string; h: string; w: number; hgt: number; len: number }; const tone = { skin: L.skin, hair: L.hair };
  const hips = [v3(-0.095 * bd.hips, 0, HIP_Z), v3(0.095 * bd.hips, 0, HIP_Z)];
  const regrow = () => {
    setHeadSex(bd.sex);
    for (const g of [hairG, beardG]) { head.remove(g); g.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); }
    hairG = buildHair(hairNow, part, M.hair, M.hairD, head); beardG = buildBeard(beardNow, part, M.hair, M.stub, head);
  };
  /** the frame: size, shoulder, hip and waist width, and for a female body the bust, lashes, softer brows, a slightly smaller head and fuller lips */
  const applyBuild = () => {
    const f = bd.sex === 'f';
    if (bd.sex !== headSexNow) { // a different sex is a differently sculpted head: re-shape the skull, put the face back on it, and regrow the hair and beard to fit
      headSexNow = bd.sex; setHeadSex(bd.sex); refit(); regrow(); for (const b of blush) { const s = b.userData.s as number; b.position.z = faceZ(s * 0.088, 0.128) - 0.002; }
    }
    root.scale.setScalar(bd.size); SH.x = 0.2 * bd.shoulders; hips[0].x = -0.095 * bd.hips; hips[1].x = 0.095 * bd.hips;
    lashes.forEach((l) => { l.visible = f; }); for (const l of liners) l.visible = f; for (const b of blush) b.scale.set(f ? 0.028 : 0.017, f ? 0.015 : 0.009, 0.006);
    brows.forEach((b) => { b.scale.set(f ? 0.86 : 1.15, f ? 0.5 : 1.35, f ? 0.8 : 1.3); }); Object.assign(faceKit, f ? { eye: 1.2, browY: 0.016, tilt: -0.2, mouthX: 1 } : { eye: 0.88, browY: -0.008, tilt: 0.08, mouthX: 0.9 });
    lashes.forEach((l) => l.scale.set(1.35, 1.25, 1)); ears.forEach((e) => e.scale.set(0.5 * (f ? 0.85 : 1.08), 1.15 * (f ? 0.85 : 1.08), 0.8));
    nose.scale.set(f ? 0.6 : 0.95, f ? 0.88 : 1.2, f ? 0.85 : 1.25); bridge.scale.set(f ? 0.65 : 1.15, f ? 0.8 : 1.2, f ? 0.7 : 1.2); for (const e of eyes) e.children[1].scale.set(f ? 0.023 : 0.018, f ? 0.031 : 0.023, 0.011);
    const mg = f ? mouthF : mouthM; if (mouth.geometry !== mg) mouth.geometry = mg; head.scale.set(f ? 1.09 : 1.23, f ? 1.15 : 1.2, f ? 1.14 : 1.2); M.mouth.color.set(f ? '#b8465a' : '#6e2a2a');
  };
  // ---- clothes: compose the outfit (wardrobe.ts). The body's clothes are painted and shaped in person.ts; here are the shoes, hood and scarf.
  const hood = part(new THREE.SphereGeometry(0.1, 14, 10), GM.hood, torso); hood.scale.set(1.5, 0.9, 0.95); hood.position.set(0, 0.5, -0.095); // a bunched cowl that sits on the shoulders behind the neck
  const scarfRing = part(new THREE.TorusGeometry(0.09, 0.04, 8, 20), GM.scarf, torso); scarfRing.rotation.x = Math.PI / 2 - 0.12; scarfRing.position.set(0, 0.5, 0.005);
  const scarfEnd = part(new THREE.BoxGeometry(0.07, 0.27, 0.034), GM.scarf, torso); scarfEnd.position.set(0.06, 0.37, 0.108); scarfEnd.rotation.z = 0.08;
  let wished: Wear = opts.wear ?? DEFAULT_WEAR, wearing: Wear = wearFor(wished, bd.sex), custom: Pal = { ...MECH, a: L.suit, b: L.suitD, c: L.hi }, dressed = compose(wearing, custom);
  // no clothes at all (the shower): bare feet are the shoe shape in the skin colour, a little smaller. person.ts adds the pixel censor over the private areas
  let bare = false;
  const bareDress = () => ({ ...compose({ top: '', outer: '', bottom: '', shoes: '', extra: '' }), shoe: { col: tone.skin, sole: tone.skin, h: 'low' as const, w: 0.82, hgt: 0.62, len: 0.86 } });
  const applyDress = () => {
    const d = (dressed = bare ? bareDress() : compose(wearing, custom));
    GM.shoe.color.set(d.shoe.col); GM.sole.color.set(d.shoe.sole); shoeNow = d.shoe; for (const l of legs) l.foot.scale.set(d.shoe.w, d.shoe.hgt, d.shoe.len);
    Object.assign(fitNow, d.fit); applyBuild(); // fit: how roomy the clothes are
    hood.visible = !!d.hood; if (d.hood) GM.hood.color.set(d.hood); scarfRing.visible = scarfEnd.visible = !!d.scarf; if (d.scarf) GM.scarf.color.set(d.scarf);
  };
  applyDress();
  // ---- detail levels. 'high' is the whole model (the player up close, the mechanic in a close shot); 'low' drops what cannot be seen from across a room: lashes, pupils, ears,
  // the nose bridge and the ink lines round the headset cups.
  // Tiny parts never cast a shadow at either level: a hand's shadow is not seen.
  const fine: THREE.Object3D[] = [...lashes as THREE.Object3D[], ...glints, ...blush, ...eyes.map((g) => g.children[2])], fineInk: THREE.Object3D[] = [];
  head.traverse((o) => { if (o !== head && (o as THREE.Mesh).isMesh && !(o as THREE.Mesh).userData.hairPiece) { const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); if (g.boundingSphere!.radius * o.scale.x * 1.1 < 0.06 && o.parent === head) fine.push(o); } });
  for (const o of cups) { const h = o.children.find((c) => (c as THREE.Mesh).isMesh); if (h) fineInk.push(h); }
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
    /** take everything off or put it back on; the outfit worn is remembered */
    undress(on: boolean) { if (on === bare) return; bare = on; applyDress(); },
    get bare() { return bare; },
    /** the work clothes in other colours (staff palettes; the old outfit swap) */
    recolour(suit: string, suitD: string) { custom = { ...custom, a: suit, b: suitD }; applyDress(); },
    /** change the person: hair style and colour, skin, eye colour (a character creator or a trip to the salon) */
    restyle(o: { hair?: HairStyle; hairColour?: string; beard?: BeardStyle; skin?: string; iris?: string; helmet?: 'arm' | 'on' | 'away' }) {
      if (o.hairColour) tone.hair = o.hairColour; let skinChanged = false; if (o.skin && o.skin !== tone.skin) skinChanged = true; if (o.skin) tone.skin = o.skin; M.stub.color.set(stubble(tone.skin, tone.hair)); if (skinChanged) applyDress();
      if (o.beard !== undefined) { beardNow = o.beard; setHeadSex(bd.sex); head.remove(beardG); beardG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); beardG = buildBeard(o.beard, part, M.hair, M.stub, head); }
      if (o.hairColour) { M.hair.color.set(o.hairColour); M.hairD.color.set(shadeColour(o.hairColour)); (M.hair as THREE.MeshToonMaterial).emissive.copy(glowColour(o.hairColour)); (M.hairD as THREE.MeshToonMaterial).emissive.copy(glowColour(shadeColour(o.hairColour))).multiplyScalar(0.5); } if (o.skin) M.skin.color.set(o.skin); if (o.iris) mats.iris.color.set(o.iris);
      if (o.hair) { hairNow = o.hair; setHeadSex(bd.sex); head.remove(hairG); hairG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); hairG = buildHair(o.hair, part, M.hair, M.hairD, head); }
    },
    head: () => head,
    /** the rig's own parts and numbers, for person.ts (the skinned body copies their poses each frame) */
    rig: { get pelvis() { return pelNow; }, root, torso, legs, arms, A, B, T, get dressed() { return dressed; }, get skin() { return tone.skin; }, get fit() { return fitNow; }, get build() { return bd; }, legJ, gear: gearBits, props: [tablet, can, spanner] as THREE.Object3D[], get hair() { return hairG; }, get beard() { return beardG; }, get hairStyle() { return hairNow; }, get beardStyle() { return beardNow; } },
    /** 'low' for a character far from the camera or one of a crowd; 'high' for the player and close shots */
    setDetail, get detail() { return detail; },
    /** the joints in the figure's own frame (+z forward), as last posed: used to check the standing alignment against the plumb line (pose.ts, test/pose.test.ts) */
    joints() { root.updateMatrixWorld(true); const to = (o: THREE.Object3D, p: V) => root.worldToLocal(o.localToWorld(p.clone())), l = legJ[1]; return { crown: to(head, v3(0, 0.34, 0)), ear: to(head, v3(0.149, 0.168, -0.004)), shoulder: to(torso, v3(SH.x, SH.y, 0)), hip: l?.hip.clone(), knee: l?.mid.clone(), ankle: l?.end.clone(), toe: to(legs[1].foot, v3(0, 0, 0.125)), heel: to(legs[1].foot, v3(0, 0, -0.125)) }; },
    /** the head can be clicked (person.ts adds the body) */
    hit: [skull] as THREE.Object3D[],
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
      const x = f.face;
      if (x) {
        head.rotation.x += x.pitch; head.rotation.y += x.yaw; head.rotation.z += x.roll;
        eyes.forEach((e, i) => {
          const s = i ? 1 : -1; e.scale.y = cl * faceKit.eye * x.lid;
          e.children[1].position.set(s * -0.002 + x.gazeX * 0.007, -0.001 + x.gazeY * 0.008, 0.006); e.children[2].position.set(s * -0.002 + x.gazeX * 0.008, -0.001 + x.gazeY * 0.009, 0.011);
        });
        brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = (x.brow + faceKit.tilt) * s; b.position.y = faceKit.browY + 0.228 + x.lift + (i ? x.asym : -x.asym * 0.35); });
        const depth = Math.max(0.2, Math.abs(x.curve)) + x.open * 0.75; // parting the lips is the same mouth, drawn deeper and a little narrower
        mouth.rotation.z = (x.curve >= 0 ? Math.PI : 0) + x.smirk; mouth.scale.set(faceKit.mouthX * (0.66 + 0.55 * Math.max(0, x.curve) + 0.1 * Math.abs(x.curve)) * (1 - 0.3 * x.open), depth, 1);
        mouth.position.y = 0.094 + (x.curve >= 0 ? 1 : -1) * 0.017 * depth; // the arc hangs above or below its middle: keep the mouth where it was
      }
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
