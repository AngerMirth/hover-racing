import * as THREE from 'three';
import { characterOutline, outlineHull, toon } from './toon.ts';
import { canvas } from './kit.ts';
import { MECHANIC_LOOK, type Look, type Mood } from './mechanic.ts';
import type { Gesture } from './life.ts';
import { buildFace, faceMats, faceZ, hairFrontZ, type BeardStyle, type Build, type HairStyle } from './people.ts';
import { buildBeard, buildHair, glowColour, hairGlow, hairTexture, shadeColour } from './hair.ts';

/**
 * The lead mechanic as a 3D character: the same person as the 2D rig (same palette, shoulder-length dark hair, goggles pushed up, headset round the neck, yellow epaulettes),
 * built from toon primitives with inked outlines, so she belongs to the same world as the cars. Joints are solved with two-bone IK (arms in the torso's frame, legs in the
 * body's frame), so a hand can be sent to a point in the room, and feet plant while walking. She faces +z in her own space; the room positions and turns her.
 */
type V = THREE.Vector3;
const Y = new THREE.Vector3(0, 1, 0), v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

/** Two-bone IK: from `root` to `target` with bone lengths a and b, the middle joint bending toward `pole`. */
export function ik(root: V, target: V, a: number, b: number, pole: V) {
  const d = target.clone().sub(root), len = Math.max(0.02, d.length()), dist = Math.min(len, a + b - 0.002), dir = d.divideScalar(len);
  const end = root.clone().addScaledVector(dir, dist), along = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - along * along));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
  return { mid: root.clone().addScaledVector(dir, along).addScaledVector(p, h), end };
}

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
export function createMechanic(opts: { look?: Look; short?: boolean; hair?: HairStyle; beard?: BeardStyle; build?: Build; gear?: boolean } = {}) {
  const L = opts.look ?? MECHANIC_LOOK, hairStyle: HairStyle = opts.hair ?? (opts.short ? 'side' : 'long'), bd: Required<Build> = { size: 1, shoulders: 1, hips: 1, waist: 1, sex: 'm', ...opts.build };
  const outer = new THREE.Group(), root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); outer.add(root); root.scale.setScalar(bd.size);
  const M = {
    skin: toon({ color: L.skin, spec: 0.02 }), suit: cloth(L.suit), suitD: cloth(L.suitD), hi: cloth(L.hi, 0.12), hair: toon({ color: L.hair, spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(L.hair), emissiveMap: hairGlow() }), hairD: toon({ color: shadeColour(L.hair), spec: 0, rim: 0, size: 0.97, map: hairTexture(), emissive: glowColour(shadeColour(L.hair)).multiplyScalar(0.5), emissiveMap: hairGlow() }),
    stub: toon({ color: stubble(L.skin, L.hair), spec: 0, rim: 0 }), boot: toon({ color: '#1d1b26', spec: 0.15 }), dark: toon({ color: '#2a2d38', spec: 0.12 }), eye: toon({ color: '#1b1420', spec: 0 }), lens: toon({ color: '#ffb21e', spec: 0.8 }), mouth: toon({ color: '#7a2f2f', spec: 0 }),
    screen: new THREE.MeshBasicMaterial({ color: '#6fd3ff', toneMapped: false }), steel: toon({ color: '#aab4c4', spec: 0.9 }),
  };
  const part = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, ink = true) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); if (ink) { const h = outlineHull([g], characterOutline); if (h) o.add(h); } return o; };
  const capsule = (r: number, len: number) => { const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 10); g.translate(0, len / 2, 0); return g; };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 18, 14);

  // ---- body
  const pads: THREE.Mesh[] = [], HIP = 0.86, SH = v3(0.2 * bd.shoulders, 0.44, 0), A = 0.29, B = 0.28, T = 0.44, S = 0.43;
  root.add(torso); torso.position.y = HIP;
  const chest = part(new THREE.CapsuleGeometry(0.165, 0.3, 4, 14), M.suit, torso); chest.scale.set(bd.shoulders, 1, 0.72); chest.position.y = 0.26;
  const pelvis = part(sphere(0.17), M.suitD, torso); pelvis.scale.set(bd.hips, 0.7, 0.75); pelvis.position.y = -0.02;
  const belt = part(new THREE.CylinderGeometry(0.165, 0.165, 0.05, 18), M.dark, torso, false); belt.scale.set(bd.waist, 1, 0.75); belt.position.y = 0.04;
  const bust = [-1, 1].map((s) => { const b = part(sphere(0.06), M.suit, torso, false); b.scale.set(1, 0.95, 0.8); b.position.set(s * 0.064 * bd.shoulders, 0.315, 0.098); return b; });
  // shoulder caps: domes that enclose the arm's joint, so the arm's top never shows through them whichever way it is raised
  for (const s of [-1, 1]) { const pad = part(new THREE.SphereGeometry(0.074, 18, 12), M.hi, torso); pad.scale.set(1.08, 0.82, 1.02); pad.position.set(s * 0.2 * bd.shoulders, 0.452, 0); pads.push(pad); }
  const neck = part(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), M.skin, torso, false); neck.position.y = 0.53;
  const set = part(new THREE.TorusGeometry(0.1, 0.022, 8, 20), M.dark, torso, false); set.rotation.x = Math.PI / 2 - 0.25; set.position.set(0, 0.5, 0.01);
  const cups = [-1, 1].map((s) => { const cup = part(sphere(0.038), M.dark, torso, false); cup.position.set(s * 0.1, 0.49, 0.0); return cup; });

  // ---- head (pivots at the neck); faces +z
  torso.add(head); head.position.y = 0.55; head.scale.setScalar(1.2);
  const mats = { skin: M.skin, hair: M.hair, mouth: M.mouth, ...faceMats(L.iris) };
  const { skull, eyes, brows, mouth } = buildFace(part, mats, head);
  let hairG = buildHair(hairStyle, part, M.hair, M.hairD, head), beardG = buildBeard(opts.beard ?? 'none', part, M.hair, M.stub, head);
  const lashes = eyes.flatMap((g, i) => { const s = i ? 1 : -1; return [0, 1].map((k) => { const l = part(new THREE.BoxGeometry(0.03, 0.007, 0.012), M.dark, g, false); l.position.set(s * (0.027 + k * 0.004), 0.042 + k * 0.006, 0.004); l.rotation.z = -s * (0.45 + k * 0.3); return l; }); });
  // polish: catchlights in the eyes (the single biggest 'alive' cue in small stylised characters), a faint blush, a collar where the headset is not worn, light boot soles
  const white = toon({ color: '#ffffff', spec: 0, rim: 0 }), blushM = toon({ color: '#e07a6c', spec: 0, rim: 0 });
  const glints = eyes.flatMap((g, i) => { const s = i ? 1 : -1; const a = part(new THREE.SphereGeometry(1, 8, 6), white, g, false); a.scale.set(0.0075, 0.0095, 0.006); a.position.set(s * -0.002 + 0.008, 0.012, 0.0145); a.castShadow = false; return [a]; });
  const blush = [-1, 1].map((s) => { const b = part(new THREE.SphereGeometry(1, 10, 8), blushM, head, false); b.scale.set(0.026, 0.014, 0.006); b.position.set(s * 0.088, 0.128, faceZ(s * 0.088, 0.128) - 0.002); b.rotation.y = s * 0.55; b.castShadow = false; return b; });
  const collar = part(new THREE.TorusGeometry(0.073, 0.02, 8, 20), M.suitD, torso, false); collar.rotation.x = Math.PI / 2 - 0.15; collar.position.set(0, 0.488, 0.008);
  const zip = part(new THREE.CapsuleGeometry(0.0055, 0.4, 3, 6), M.dark, torso, false); zip.position.set(0, 0.27, 0.119 * 1.0); zip.castShadow = false;
  // goggles pushed up on the forehead and a headset round the neck: the mechanic and the staff wear them, a person at home does not
  const gearBits: THREE.Object3D[] = [set, ...cups];
  { const strap = part(new THREE.TorusGeometry(0.17, 0.012, 6, 24), M.dark, head, false); strap.rotation.x = Math.PI / 2 + 0.2; strap.position.set(0, 0.262, -0.02); strap.scale.set(1, 1.05, 1); gearBits.push(strap);
    for (const s of [-1, 1]) { const lens = part(new THREE.CylinderGeometry(0.046, 0.046, 0.024, 14), M.lens, head); lens.position.set(s * 0.058, 0.305, hairFrontZ(s * 0.058, 0.305) - 0.004); lens.rotation.x = 1.0; const rim = part(new THREE.TorusGeometry(0.047, 0.01, 6, 14), M.dark, head, false); rim.position.copy(lens.position); rim.rotation.x = 1.0 + Math.PI / 2; gearBits.push(lens, rim); } }
  for (const o of gearBits) o.visible = opts.gear !== false; collar.visible = opts.gear === false;

  // ---- limbs: meshes positioned from the solved joints each frame
  const limb = (r: number, len: number, m: THREE.Material, parent: THREE.Object3D) => part(capsule(r, len), m, parent);
  const arms = [-1, 1].map((s) => ({ s, up: limb(0.052, A, M.suit, torso), fo: limb(0.046, B, M.suit, torso), hand: part(sphere(0.05), M.skin, torso) }));
  const legs = [-1, 1].map((s) => ({ s, th: limb(0.078, T, M.suitD, root), sh: limb(0.066, S, M.suitD, root), foot: part(new THREE.BoxGeometry(0.1, 0.075, 0.25), M.boot, root) }));
  const soleM = toon({ color: '#d9d2c4', spec: 0.05 }); for (const l of legs) { const so = part(new THREE.BoxGeometry(0.108, 0.022, 0.262), soleM, l.foot, false); so.position.y = -0.034; so.castShadow = false; }
  const cuffs = arms.map((a) => part(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), M.hi, torso, false));
  // held things
  const tablet = new THREE.Group(); tablet.visible = false; torso.add(tablet);
  part(new THREE.BoxGeometry(0.17, 0.23, 0.02), M.dark, tablet); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.19), M.screen); scr.position.z = 0.0115; tablet.add(scr);
  const can = part(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 10), toon({ color: '#d84a3a', spec: 0.6 }), torso); can.visible = false;
  const spanner = new THREE.Group(); spanner.visible = false; torso.add(spanner);
  const handle = part(new THREE.BoxGeometry(0.03, 0.26, 0.02), M.steel, spanner); handle.position.y = 0.05; const jaw = part(new THREE.TorusGeometry(0.04, 0.014, 6, 12, Math.PI * 1.5), M.steel, spanner); jaw.position.y = 0.2;

  const place = (m: THREE.Object3D, from: V, to: V) => { m.position.copy(from); m.quaternion.setFromUnitVectors(Y, to.clone().sub(from).normalize()); };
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
      default: return { p: v3(s * 0.235, -0.1, 0.02), pole: v3(s * 0.3, -1, -0.4) };
    }
  };

  let hy = 0, hp = 0, hr = 0, lean = 0; const tone = { skin: L.skin, hair: L.hair };
  const hips = [v3(-0.095 * bd.hips, 0, 0), v3(0.095 * bd.hips, 0, 0)];
  /** the frame: size, shoulder, hip and waist width, and for a female body the bust, lashes, softer brows, a slightly smaller head and fuller lips */
  const applyBuild = () => {
    const f = bd.sex === 'f'; root.scale.setScalar(bd.size); chest.scale.x = bd.shoulders; pelvis.scale.x = bd.hips; belt.scale.x = bd.waist; SH.x = 0.2 * bd.shoulders;
    pads.forEach((q, i) => { q.position.x = (i ? 1 : -1) * 0.2 * bd.shoulders; }); hips[0].x = -0.095 * bd.hips; hips[1].x = 0.095 * bd.hips;
    bust.forEach((q, i) => { q.visible = f; q.position.x = (i ? 1 : -1) * 0.064 * bd.shoulders; }); lashes.forEach((l) => { l.visible = f; }); brows.forEach((b) => { b.scale.y = f ? 0.72 : 1; });
    head.scale.setScalar(f ? 1.14 : 1.2); M.mouth.color.set(f ? '#a8444f' : '#7a2f2f');
  };
  applyBuild();
  // ---- detail levels. 'high' is the whole model (the player up close, the mechanic in a close shot); 'low' drops what cannot be seen from across a room: lashes, pupils, ears,
  // the nose bridge, and the ink lines round hands, cuffs and shoulder caps (the big shapes keep theirs, so the character still reads as the same inked figure).
  // Tiny parts never cast a shadow at either level: a hand's shadow is not seen.
  const fine: THREE.Object3D[] = [...lashes as THREE.Object3D[], ...glints, ...blush, ...eyes.map((g) => g.children[2])], fineInk: THREE.Object3D[] = [];
  head.traverse((o) => { if (o !== head && (o as THREE.Mesh).isMesh && !(o as THREE.Mesh).userData.hairPiece) { const g = (o as THREE.Mesh).geometry; g.computeBoundingSphere(); if (g.boundingSphere!.radius * o.scale.x * 1.1 < 0.06 && o.parent === head) fine.push(o); } });
  for (const o of [...arms.flatMap((a) => [a.hand]), ...cuffs, ...pads, ...cups]) { const h = o.children.find((c) => (c as THREE.Mesh).isMesh); if (h) fineInk.push(h); }
  outer.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) { m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.065) m.castShadow = false; } });
  let detail: 'high' | 'low' = 'high';
  const setDetail = (d: 'high' | 'low') => { if (d === detail) return; detail = d; const on = d === 'high'; for (const o of fine) o.visible = on && !((lashes as THREE.Object3D[]).includes(o) && bd.sex !== 'f'); for (const o of fineInk) o.visible = on; };
  return {
    group: outer, get size() { return bd.size; },
    /** change the frame live (creator): size, shoulder and hip width */
    setBuild(b: Build) { Object.assign(bd, { size: 1, shoulders: 1, hips: 1, waist: 1, sex: 'm' }, b); applyBuild(); if (detail === 'low') { detail = 'high'; setDetail('low'); } },
    /** change the clothes: jacket and trousers */
    recolour(suit: string, suitD: string) { M.suit.color.set(suit); M.suitD.color.set(suitD); },
    /** change the person: hair style and colour, skin, eye colour (a character creator or a trip to the salon) */
    restyle(o: { hair?: HairStyle; hairColour?: string; beard?: BeardStyle; skin?: string; iris?: string }) {
      if (o.hairColour) tone.hair = o.hairColour; if (o.skin) tone.skin = o.skin; M.stub.color.set(stubble(tone.skin, tone.hair));
      if (o.beard !== undefined) { head.remove(beardG); beardG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); beardG = buildBeard(o.beard, part, M.hair, M.stub, head); }
      if (o.hairColour) { M.hair.color.set(o.hairColour); M.hairD.color.set(shadeColour(o.hairColour)); (M.hair as THREE.MeshToonMaterial).emissive.copy(glowColour(o.hairColour)); (M.hairD as THREE.MeshToonMaterial).emissive.copy(glowColour(shadeColour(o.hairColour))).multiplyScalar(0.5); } if (o.skin) M.skin.color.set(o.skin); if (o.iris) mats.iris.color.set(o.iris);
      if (o.hair) { head.remove(hairG); hairG.traverse((m) => { const q = m as THREE.Mesh; if (q.geometry) q.geometry.dispose(); }); hairG = buildHair(o.hair, part, M.hair, M.hairD, head); }
    },
    head: () => head,
    /** 'low' for a character far from the camera or one of a crowd; 'high' for the player and close shots */
    setDetail, get detail() { return detail; },
    /** meshes that can be clicked */
    hit: [chest, skull, ...legs.map((l) => l.th)] as THREE.Object3D[],
    animate(f: Frame) {
      const k = clamp(f.speed / 1.2, 0, 1), g = f.gesture ? Math.sin(Math.PI * clamp(f.gesture.p, 0, 1)) : 0, gn = f.gesture?.name;
      // ---- legs: feet follow a stride cycle (planted when standing), body bobs a little
      const bob = Math.abs(Math.cos(f.phase)) * 0.028 * k, hipY = f.hip ?? (HIP - 0.035 + bob - (gn === 'sigh' ? 0.02 * g : 0));
      root.updateMatrixWorld(true);
      legs.forEach((l, i) => {
        const ph = f.phase + (l.s > 0 ? 0 : Math.PI), fz = Math.sin(ph) * 0.3 * k, lift = Math.max(0, Math.cos(ph)) * 0.14 * k;
        const hip = hips[i].clone().setY(hipY), foot = f.feet ? f.feet[i].clone() : v3(l.s * (0.105 - 0.01 * k), 0.04 + lift, fz + 0.02);
        const r = ik(hip, foot, T, S, f.feet ? v3(0, 1, 0.3) : v3(0, 0.2, 1)); place(l.th, hip, r.mid); place(l.sh, r.mid, r.end); l.foot.position.set(r.end.x, foot.y, r.end.z + 0.06); l.foot.rotation.x = f.feet ? -0.1 : -Math.max(0, Math.cos(ph)) * 0.35 * k;
      });
      // ---- torso: lean (task and gesture), a little sway and breathing
      const wantLean = f.lean + (gn === 'lean' ? 0.22 * g : 0) + (gn === 'sigh' ? 0.1 * g : 0);
      lean = lerp(lean, wantLean, Math.min(1, f.dt * 6)); torso.position.y = hipY + 0.02; torso.rotation.set(lean, 0, Math.sin(f.phase) * 0.04 * k + Math.sin(f.t * 0.5 + f.seed) * 0.012);
      const br = 1 + Math.sin(f.t * 1.6 + f.seed) * 0.012; chest.scale.set(br, 1, 0.72 * br);
      // ---- head: toward the look point (the body turns first; the head finishes the job), plus gestures
      let ty = 0, tp = 0;
      if (f.look) { const lp = head.parent!.worldToLocal(f.look.clone()).sub(head.position); ty = clamp(Math.atan2(lp.x, lp.z), -1.1, 1.1); tp = clamp(-Math.atan2(lp.y - 0.1, Math.hypot(lp.x, lp.z)), -0.5, 0.5); }
      const nodE = gn === 'nod' ? Math.sin(f.gesture!.p * Math.PI * 3) * g : 0;
      const kk = Math.min(1, f.dt * 7); hy = lerp(hy, ty + (gn === 'shake' ? Math.sin(f.gesture!.p * Math.PI * 4) * 0.4 * (1 - f.gesture!.p) : 0), kk); hp = lerp(hp, tp + nodE * 0.28 + (gn === 'lookUp' ? -0.4 * g : 0) + (gn === 'sigh' ? 0.2 * g : 0), kk); hr = lerp(hr, (gn === 'tilt' ? 0.3 * g : 0) + Math.sin(f.t * 0.5 + f.seed) * 0.02, kk);
      head.rotation.set(hp - lean * 0.5, hy, hr);
      // ---- face
      const calm = detail === 'high' && opts.gear === false && f.mood === 'focused'; // the player at home: relaxed brows and a small smile, not the mechanic's work frown
      const cl = 1 - f.blink * 0.9; for (const e of eyes) e.scale.set(1, cl, 1);
      brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = (f.mood === 'unimpressed' ? 0.28 : f.mood === 'pleased' ? -0.12 : calm ? -0.1 * 0.2 : -0.1) * -s; b.position.y = f.mood === 'pleased' ? 0.238 : f.mood === 'unimpressed' ? 0.218 : calm ? 0.232 : 0.225; });
      mouth.rotation.z = f.mood === 'pleased' ? Math.PI : f.mood === 'unimpressed' ? 0 : Math.PI; mouth.scale.set(f.mood === 'pleased' ? 1.25 : f.mood === 'unimpressed' ? 0.7 : calm ? 0.8 : 0.55, f.mood === 'focused' && !calm ? 0.2 : calm ? 0.55 : 1, 1); mouth.position.y = f.mood === 'pleased' ? 0.1 : f.mood === 'unimpressed' ? 0.085 : 0.094;
      // ---- arms
      torso.updateMatrixWorld(true);
      const sh = gn === 'shrug' ? 0.05 * g : 0;
      arms.forEach((a, i) => {
        const goal = goalPoint(i ? f.armL : f.armR, a.s, f), sp = SH.clone(); sp.x *= a.s; sp.y += sh;
        const r = ik(sp, goal.p.clone().add(v3(0, sh * 0.5, 0)), A, B, goal.pole); place(a.up, sp, r.mid); place(a.fo, r.mid, r.end); a.hand.position.copy(r.end); cuffs[i].position.copy(r.mid.clone().lerp(r.end, 0.8)); cuffs[i].quaternion.copy(a.fo.quaternion);
        if (i === 0) { can.visible = f.prop === 'can'; if (can.visible) can.position.copy(r.end).add(v3(0, 0.03, 0.02)); }
        if (i === 1 && f.armL.kind === 'tablet') { tablet.position.copy(r.end).add(v3(0.03, 0.06, 0.05)); tablet.rotation.set(-0.5, -0.2, 0); }
        if (i === 0 && f.armR.kind === 'tool') { spanner.position.copy(r.end); spanner.rotation.set(0.9, 0, 0.5); }
      });
      tablet.visible = f.armL.kind === 'tablet'; spanner.visible = f.armR.kind === 'tool';
    },
  };
}
export type Mechanic = ReturnType<typeof createMechanic>;
