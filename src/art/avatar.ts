/**
 * The game's characters on the new bodies (ubc.ts), standing in for the old ones without any scene having to change.
 *
 * figure.ts still works out every pose (walking, sitting, cooking, holding a tablet, looking at someone); it is no longer drawn. Each frame its joints are copied
 * on to the new body's bones. Clothes come from the same wardrobe as before (wear3d.ts paints them), and the creator's choices all carry across.
 * A change of looks rebuilds the body once, at the next frame.
 */
import * as THREE from 'three';
import { createMechanic } from './figure.ts';
import { characterClothOutline, characterOutline, toon } from './toon.ts';
import { createCensor } from './censor.ts';
import { paintCanvas, type PartSpec } from './dress.ts';
import { skirtHemY, skirtR, type Skirt, type Dressed } from './wardrobe.ts';
import { createUbc, inkFor, loadPack, relaxed, shoeGeo, type Follow, type Pack, type Ubc, type Who } from './ubc.ts';
import { paintOutfit, sheetOf, type Picture, type Sheet } from './wear3d.ts';
import type { FaceParams } from './expression.ts';
import type { HairStyle } from './people.ts';

const packs = new Map<Who, Pack>();
/** load both bodies before any scene is built; without them the old figures are used */
export async function loadAvatars(base = 'models/') {
  const all = await Promise.all((['male', 'female'] as const).map((w) => loadPack(w, base)));
  for (const p of all) packs.set(p.who, p);
}
export const avatarsReady = () => packs.size === 2;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const keyOf = (p: ArrayLike<number>, i: number) => `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)}`;

// ---------------------------------------------------------------- what is worked out once per body
interface Body { sheet: Sheet; tone: Record<'light' | 'dark', THREE.Color>; skull: { c: THREE.Vector3; r: THREE.Vector3 }; joint: Map<string, THREE.Vector3> }
const bodies = new Map<Who, Body>(), eyeMaps = new Map<string, THREE.Texture>();

function measure(pack: Pack): Body {
  let b = bodies.get(pack.who); if (b) return b;
  pack.scene.updateMatrixWorld(true);
  const mesh = pack.scene.getObjectByName('body') as THREE.SkinnedMesh, joint = new Map<string, THREE.Vector3>();
  for (const bone of mesh.skeleton.bones) joint.set(bone.name, bone.getWorldPosition(V()));
  const at = (n: string) => joint.get(n)!, sheet = sheetOf(mesh.geometry, at, () => false);
  // the typical skin colour of each skin picture, to tint it to the chosen tone
  const average = (t: THREE.Texture) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(t.image as CanvasImageSource, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data, ch: number[][] = [[], [], []];
    for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 2] > 25) for (let k = 0; k < 3; k++) ch[k].push(d[i + k]);
    const mid = ch.map((l) => l.sort((p, q) => p - q)[l.length >> 1] ?? 180);
    return new THREE.Color().setRGB(mid[0] / 255, mid[1] / 255, mid[2] / 255, THREE.SRGBColorSpace);
  };
  // the skull, for fitting goggles and the hair styles the pack has no model for
  const pos = mesh.geometry.getAttribute('position'), ji = mesh.geometry.getAttribute('skinIndex'), jw = mesh.geometry.getAttribute('skinWeight'), head = mesh.skeleton.bones.findIndex((q) => q.name === 'Head');
  const eyes = new THREE.Box3().setFromBufferAttribute((pack.scene.getObjectByName('eyes') as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute), ey = (eyes.min.y + eyes.max.y) / 2;
  const box = new THREE.Box3();
  for (let i = 0; i < pos.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (ji.getComponent(i, k) === head) w += jw.getComponent(i, k); if (w > 0.8 && pos.getY(i) > ey + 0.02) box.expandByPoint(V().fromBufferAttribute(pos, i)); }
  const skull = { c: V(0, ey, (box.min.z + box.max.z) / 2), r: V(box.max.x, box.max.y - ey, (box.max.z - box.min.z) / 2) };
  bodies.set(pack.who, (b = { sheet, tone: { light: average(pack.tex.light), dark: average(pack.tex.dark) }, skull, joint }));
  return b;
}

/** the eye picture with its iris in the chosen colour */
function eyeMap(pack: Pack, iris: string): THREE.Texture {
  const key = pack.who + iris; let t = eyeMaps.get(key); if (t) return t;
  const img = pack.tex.eye.image as HTMLImageElement, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), want = new THREE.Color(iris).convertLinearToSRGB(), R = c.width * 0.108;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const k = (j * c.width + i) * 4, r = d.data[k], g = d.data[k + 1], b = d.data[k + 2];
    if (Math.hypot(i - c.width / 2, j - c.height / 2) > R || r - b < 8 || r > 200) continue;
    const lum = (r + g + b) / 3 / 62; d.data[k] = Math.min(255, want.r * 255 * lum); d.data[k + 1] = Math.min(255, want.g * 255 * lum); d.data[k + 2] = Math.min(255, want.b * 255 * lum);
  }
  x.putImageData(d, 0, 0);
  t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; eyeMaps.set(key, t); return t;
}

// ---------------------------------------------------------------- an ordinary build
/**
 * The free bodies are drawn as superheroes. Each part is drawn in towards its own bone by these shares to give an everyday build,
 * the man's more than the woman's; a slight build takes more off and a sturdy one hardly any.
 */
const SLIM: Record<Who, Record<string, number>> = {
  male: { upperarm: 0.72, lowerarm: 0.82, hand: 0.9, clavicle: 0.8, spine_03: 0.83, spine_02: 0.9, spine_01: 0.94, pelvis: 0.97, thigh: 0.86, calf: 0.88, neck_01: 0.84 },
  female: { upperarm: 0.86, lowerarm: 0.9, hand: 0.94, clavicle: 0.92, spine_03: 0.94, spine_02: 0.96, spine_01: 0.98, pelvis: 0.99, thigh: 0.94, calf: 0.93, neck_01: 0.92 },
};
function reshape(mesh: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3, who: Who, width: number) {
  const g = mesh.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, ji = g.getAttribute('skinIndex'), jw = g.getAttribute('skinWeight'), bones = mesh.skeleton.bones;
  const amount = width < 0.97 ? 1.45 : width > 1.03 ? 0.2 : 1, broad = width > 1.03 ? 1.045 : 1;
  const NEXT: Record<string, string> = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot' };
  const rule = bones.map((b) => {
    const m = /^(upperarm|lowerarm|hand|clavicle|thigh|calf)_([lr])$/.exec(b.name), part = m ? m[1] : b.name, f = SLIM[who][part];
    const trunk = /^(spine|pelvis)/.test(part);
    if (f === undefined) return null;
    const a = at(b.name), to = m && NEXT[part] ? at(`${NEXT[part]}_${m[2]}`) : null;
    return { s: (1 - (1 - f) * amount) * (trunk || part === 'thigh' ? broad : 1), a, axis: to ? to.clone().sub(a).normalize() : null, part, trunk };
  });
  const p = V(), d = V(), move = V();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); move.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = jw.getComponent(i, k), r = w ? rule[ji.getComponent(i, k)] : null; if (!r) continue;
      if (r.axis) { d.subVectors(p, r.a); d.addScaledVector(r.axis, -d.dot(r.axis)); }
      else if (r.trunk) d.set(p.x, 0, p.z + 0.025);
      else if (r.part === 'neck_01') d.set(p.x, 0, p.z - r.a.z - 0.01);
      else if (r.part === 'clavicle') d.set(0, p.y - r.a.y + 0.03, p.z - r.a.z);
      else d.set(0, p.y - r.a.y, p.z - r.a.z); // a hand
      move.addScaledVector(d, (r.s - 1) * w);
    }
    p.add(move); pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
}

/** push the clothed parts out from the skin, filling the grooves between muscles so cloth hangs over them */
function fitCloth(mesh: THREE.SkinnedMesh, pic: Picture, outer: number, legs: { radius: number; foot: THREE.Vector3; knee: THREE.Vector3 } | null, at: (n: string) => THREE.Vector3) {
  const g = mesh.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute, uv = g.getAttribute('uv'), ix = g.getIndex()!.array, P = pos.array as Float32Array;
  const soft = relaxed(pos, nor, ix, 14), keys = new Array<string>(pos.count), ids = new Map<string, number>(), of = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) { keys[i] = keyOf(P, i * 3); let id = ids.get(keys[i]); if (id === undefined) ids.set(keys[i], (id = ids.size)); of[i] = id; }
  const cover = new Uint8Array(ids.size);
  for (let i = 0; i < pos.count; i++) cover[of[i]] = Math.max(cover[of[i]], pic.layerAt(uv.getX(i), uv.getY(i)));
  // cloth shades evenly: the body's normals, averaged with their neighbours until the muscles no longer show in the light
  let even = Array.from({ length: ids.size }, () => V());
  for (let i = 0; i < pos.count; i++) even[of[i]].add(V().fromBufferAttribute(nor, i));
  even.forEach((n) => n.normalize());
  const near: number[][] = even.map(() => []);
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = of[ix[i + k]], b = of[ix[i + ((k + 1) % 3)]]; near[a].push(b); near[b].push(a); }
  for (let r = 0; r < 10; r++) even = even.map((n, i) => { if (!cover[i] || !near[i].length) return n; const sum = V(); for (const j of near[i]) sum.add(even[j]); return sum.normalize().add(n).normalize(); });
  // a sleeve has its own width, and the front of a top falls from the chest instead of following every hollow
  const shoulder = at('upperarm_l'), elbow = Math.abs(at('lowerarm_l').x), wrist = Math.abs(at('hand_l').x), chestY = at('spine_03').y, waistY = at('pelvis').y + 0.09, armX = Math.abs(shoulder.x);
  let bustZ = 0, bustY = chestY;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.12 && Math.abs(pos.getY(i) - chestY) < 0.1 && pos.getZ(i) > bustZ) { bustZ = pos.getZ(i); bustY = pos.getY(i); }
  for (let i = 0; i < pos.count; i++) {
    const c = cover[of[i]]; if (!c) continue;
    const n = soft.normal[soft.of[i]], lift = c === 2 ? outer : c === 3 ? (pos.getY(i) > at('foot_l').y + 0.03 ? 0.009 : 0) : 0.006;
    const trunk = Math.abs(pos.getX(i)) < 0.2 && pos.getY(i) > 0.85 ? 1 : 0.5, push = c === 3 ? 0 : soft.push[soft.of[i]] * trunk;
    pos.setXYZ(i, pos.getX(i) + n.x * (lift + push), pos.getY(i) + n.y * (lift + push), pos.getZ(i) + n.z * (lift + push));
    const e = even[of[i]]; nor.setXYZ(i, e.x, e.y, e.z);
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), ax = Math.abs(px);
    if (ax > armX + 0.03 && ax < wrist - 0.015 && py > shoulder.y - 0.15) {
      const k = armX > 0.18 ? 1 : 0.84, R = k * (ax < elbow ? 0.058 - 0.01 * clamp((ax - armX) / (elbow - armX), 0, 1) : 0.048 - 0.015 * clamp((ax - elbow) / (wrist - elbow), 0, 1)), dy = py - (shoulder.y - 0.004), dz = pz - shoulder.z, r = Math.hypot(dy, dz);
      if (r < R && r > 1e-4) pos.setXYZ(i, px, shoulder.y - 0.004 + dy * R / r, shoulder.z + dz * R / r);
    } else if (py > waistY && py < bustY + 0.1 && pz > 0 && ax < 0.13) {
      const to = bustZ - 0.012 * (px / 0.1) ** 2 - (py < bustY ? (bustY - py) * 0.2 : (py - bustY) * 0.55);
      if (to > pz) pos.setZ(i, pz + (to - pz) * 0.95 * sm(waistY, waistY + 0.09, py) * sm(0.035, 0.085, pz));
    }
    // long trousers hang straight from the knee instead of following the calf and ankle in
    const y = pos.getY(i);
    if (legs && y < legs.knee.y + 0.08 && y > legs.foot.y - 0.02) {
      const k = clamp((y - legs.foot.y) / (legs.knee.y - legs.foot.y), 0, 1), side = Math.sign(pos.getX(i)), cx = side * Math.abs(legs.foot.x + (legs.knee.x - legs.foot.x) * k), cz = legs.foot.z + (legs.knee.z - legs.foot.z) * k;
      const dx = pos.getX(i) - cx, dz = pos.getZ(i) - cz, r = Math.hypot(dx, dz), R = legs.radius * (1 + 0.06 * k);
      if (r < R && r > 1e-4) pos.setXYZ(i, cx + dx * R / r, y, cz + dz * R / r);
    }
  }
  pos.needsUpdate = nor.needsUpdate = true;
}

/** the skin's material, with the outfit's picture laid over the skin picture */
function wearing(m: THREE.MeshToonMaterial, cloth: THREE.Texture) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uCloth = { value: cloth };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uCloth;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec4 cl = texture2D( uCloth, vMapUv ); if ( cl.a > 0.5 ) diffuseColor.rgb = cl.rgb / cl.a; }');
  };
  m.customProgramCacheKey = () => 'toon-v4-worn';
}

// ---------------------------------------------------------------- the parts that stand off the body
const SKIRT: PartSpec = { zone: 'skirt', y0: -0.95, y1: 0.09, w: 512, h: 256, rad: 0.2 };
/** a skirt or a coat's tails: rings round the body from the waist down, never inside it */
function skirtMesh(body: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3, sk: Skirt, tail: boolean, over: Skirt | null) {
  const pos = body.geometry.getAttribute('position'), armX = Math.abs(at('upperarm_l').x), pelvisY = at('pelvis').y, thighY = at('thigh_l').y, kneeY = at('calf_l').y;
  const world = (y: number) => (y >= 0 ? pelvisY + y : thighY + y * ((thighY - kneeY) / 0.44) + 0.02 * sm(-0.3, 0, y));
  const hemY = skirtHemY(sk, tail), N = 14, S = 40, out: number[] = [], uv: number[] = [], ji: number[] = [], jw: number[] = [], ix: number[] = [];
  const bone = (n: string) => body.skeleton.bones.findIndex((b) => b.name === n), PEL = bone('pelvis'), SPINE = bone('spine_01'), TL = bone('thigh_l'), TR = bone('thigh_r'), CL = bone('calf_l'), CR = bone('calf_r');
  let rx = 0, z0 = 0, z1 = 0;
  for (let i = 0; i <= N; i++) {
    const y = 0.075 + (hemY - 0.075) * (i / N), wy = world(y);
    let w = 0, a = 9, b = -9;
    for (let k = 0; k < pos.count; k++) if (Math.abs(pos.getY(k) - wy) < 0.035 && Math.abs(pos.getX(k)) < armX + 0.03) { w = Math.max(w, Math.abs(pos.getX(k))); a = Math.min(a, pos.getZ(k)); b = Math.max(b, pos.getZ(k)); }
    if (i === 0) { rx = w; z0 = a; z1 = b; } else if (y > -0.2) { rx = Math.max(rx, w); z0 = Math.min(z0, a); z1 = Math.max(z1, b); } // past the hips it hangs, it does not follow the legs in
    const flare = skirtR(y, hemY, sk.flare) - skirtR(0.075, hemY, sk.flare), inner = over ? skirtR(y, skirtHemY(over, false), over.flare) - skirtR(0.075, skirtHemY(over, false), over.flare) : 0, room = (tail ? 0.018 : 0.014), spread = tail ? 0.5 : 0.75;
    const hx = rx + room + Math.max(flare, inner) * spread, hz = (z1 - z0) / 2 + room + Math.max(flare, inner) * 0.55, cz = (z0 + z1) / 2;
    const dd = -0.02 - y, wT = 0.9 * sm(0.02, 0.3, dd), kS = sm(0.44, 0.56, dd), top = sm(0, 0.075, y);
    for (let j = 0; j <= S; j++) {
      const turn = j / S - 0.5, az = (turn + (tail ? Math.sign(turn || 1) * 0.04 * (1 - Math.abs(turn) * 2) : 0)) * Math.PI * 2, x = hx * Math.sin(az), kl = sm(-0.1, 0.1, x);
      out.push(x, wy, cz + hz * Math.cos(az)); uv.push(j / S, (clamp(y, SKIRT.y0, SKIRT.y1) - SKIRT.y0) / (SKIRT.y1 - SKIRT.y0));
      const list: [number, number][] = [[PEL, (1 - wT) * (1 - top * 0.5)], [SPINE, (1 - wT) * top * 0.5], [TL, wT * kl * (1 - kS)], [TR, wT * (1 - kl) * (1 - kS)], [CL, wT * kl * kS], [CR, wT * (1 - kl) * kS]];
      const best = list.filter((q) => q[1] > 1e-4).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = best.reduce((s, q) => s + q[1], 0); while (best.length < 4) best.push([0, 0]);
      ji.push(...best.map((q) => q[0])); jw.push(...best.map((q) => q[1] / sum));
    }
  }
  // a coat's tails part at the front
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { if (tail && j === S / 2) continue; const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jw, 4));
  geo.setIndex(ix); geo.computeVertexNormals();
  const map = new THREE.CanvasTexture(paintCanvas(SKIRT, sk.ops, '')); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mesh = new THREE.SkinnedMesh(geo, toon({ color: '#ffffff', map, spec: 0, rim: 0.1, side: THREE.DoubleSide, alphaTest: 0.5 }));
  mesh.castShadow = true; mesh.frustumCulled = false; body.parent!.add(mesh); mesh.bind(body.skeleton, body.bindMatrix); inkFor(mesh, undefined, characterClothOutline);
  return mesh;
}

/** fix a part, given where it sits on the standing body, to a bone */
function pin(body: THREE.SkinnedMesh, name: string, part: THREE.Object3D) {
  const bone = body.skeleton.bones.find((b) => b.name === name)!; part.updateMatrix(); part.matrix.premultiply(bone.matrixWorld.clone().invert()).decompose(part.position, part.quaternion, part.scale); bone.add(part);
}
function solid(geo: THREE.BufferGeometry, col: THREE.ColorRepresentation, spec = 0) {
  const m = new THREE.Mesh(geo, toon({ color: col, spec, rim: 0.08 })); m.castShadow = true; const hull = new THREE.Mesh(geo, characterOutline); hull.userData.outline = true; m.add(hull); return m;
}

// ---------------------------------------------------------------- the person
const HAIR: Partial<Record<HairStyle, 'Parted' | 'Buzzed' | 'Long' | 'Buns'>> = { side: 'Parted', crop: 'Buzzed', long: 'Long' };
const BOOT_FROM = { low: 0.845, ankle: 0.8, high: 0.66, knee: 0.48 } as const;
const FACE0: FaceParams = { brow: 0, lift: 0, asym: 0, lid: 1, curve: 0, smirk: 0, open: 0, round: 0, wide: 0, bare: 0, gape: 0, pitch: 0, yaw: 0, roll: 0, gazeX: 0, gazeY: 0 };
const MOODS: Record<string, FaceParams> = {
  focused: { ...FACE0, brow: 0.05, curve: 0.02, lid: 0.97 }, calm: { ...FACE0, curve: 0.22 }, pleased: { ...FACE0, curve: 0.75, lift: 0.006, lid: 0.9 }, unimpressed: { ...FACE0, brow: 0.2, curve: -0.3, lid: 0.82, asym: 0.008 },
};
const GRIPS = new Set(['tablet', 'tool', 'drink', 'stir', 'paint', 'bar']);

export type AvatarOpts = NonNullable<Parameters<typeof createMechanic>[0]>;
export function createAvatar(opts: AvatarOpts = {}) {
  const fig = createMechanic(opts), rig = fig.rig, { root, torso } = rig, head = fig.head();
  const look = { skin: opts.look?.skin ?? '#b87a56', hair: opts.look?.hair ?? '#241b22', iris: opts.look?.iris ?? '#3a2a20' };
  let sex: Who = opts.build?.sex === 'f' ? 'female' : 'male', shoulders = opts.build?.shoulders ?? 1;
  let detail: 'high' | 'low' = 'high';

  // nothing of the old figure is drawn but what it holds
  const keep = new Set<THREE.Object3D>(); for (const o of rig.props) o.traverse((c) => keep.add(c));
  const mute = () => fig.group.traverse((o) => { if (o !== model?.group && (o as THREE.Mesh).isMesh && !keep.has(o) && !o.userData.mine) o.layers.disableAll(); });

  const face = new THREE.Object3D(); root.add(face); // where scenes look for the head (its speech bubbles and close-ups)
  const hips = new THREE.Object3D(), chest = new THREE.Object3D(); root.add(hips, chest);
  const censor = createCensor(hips, chest);
  for (const anchor of [hips, chest]) anchor.traverse((o) => { o.userData.mine = true; });

  let model: Ubc | null = null, made: THREE.Object3D[] = [], built = '', cloth: THREE.Texture | null = null;
  const hit: THREE.Object3D[] = [];
  const stateKey = () => JSON.stringify([sex, shoulders, look, rig.hairStyle, rig.beardStyle, rig.dressed, fig.bare]);

  function build() {
    const key = stateKey(); if (key === built && model) return; built = key;
    scrap();
    const pack = packs.get(sex)!, body_ = measure(pack), d: Dressed = rig.dressed, bare = fig.bare;
    const beardStyle = rig.beardStyle, hairStyle = rig.hairStyle;
    const want = new THREE.Color(look.skin), dark = want.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l < 0.34, base = body_.tone[dark ? 'dark' : 'light'];
    const tint = new THREE.Color(want.r / base.r, want.g / base.g, want.b / base.b);
    const packBeard = sex === 'male' && beardStyle !== 'none' && beardStyle !== 'stubble';
    const later: ((body: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3) => void)[] = [];
    model = createUbc(pack, {
      outfit: 'custom', skin: dark ? 'dark' : 'light', hair: HAIR[hairStyle] ?? 'Parted', hairColour: look.hair, beard: packBeard,
      custom: {
        bald: !HAIR[hairStyle], skin: tint, eyes: eyeMap(pack, look.iris),
        beard: (geo, marks) => shapeBeard(geo, beardStyle, marks, body_.skull.c),
        dress: (body, at, marks) => {
          reshape(body, at, sex, shoulders / (sex === 'female' ? 0.86 : 1.05));
          const sh = d.shoe, stubble = beardStyle === 'stubble' ? new THREE.Color(look.hair).convertLinearToSRGB() : null;
          const pic = paintOutfit(body_.sheet, bare ? null : d, {
            boot: bare ? undefined : { col: sh.col, from: BOOT_FROM[sh.h] },
            skin: stubble ? (data) => stubbleOn(data, body_, pack, marks, stubble) : undefined,
          });
          cloth = pic.texture;
          const loose = !d.skirt && d.legHem > 0.6 && d.fit.leg >= 1 && sh.h !== 'high' && sh.h !== 'knee';
          if (!bare) fitCloth(body, pic, 0.012 + Math.max(0, d.outer.fit - 1) * 0.1, loose ? { radius: (sex === 'female' ? 0.058 : 0.066) * d.fit.leg, foot: at('foot_l'), knee: at('calf_l') } : null, at);
          if (!bare) { // feet are inside the shoes: not drawn, so no toe can poke through
            const p = body.geometry.getAttribute('position'), ix = body.geometry.getIndex()!.array, low = at('foot_l').y - 0.008, keep: number[] = [];
            for (let i = 0; i < ix.length; i += 3) if (p.getY(ix[i]) > low || p.getY(ix[i + 1]) > low || p.getY(ix[i + 2]) > low) keep.push(ix[i], ix[i + 1], ix[i + 2]);
            body.geometry.setIndex(keep);
          }
          wearing(body.material as THREE.MeshToonMaterial, cloth);
          if (!bare) later.push(extras);
        },
      },
    });
    // things fixed to bones are added while the body still stands as modelled
    const body = model.group.getObjectByName('body') as THREE.SkinnedMesh, at = (n: string) => body_.joint.get(n)!;
    for (const f of later) f(body, at);
    gearAndHair(body, at, body_);
    model.group.traverse((o) => { o.userData.mine = true; if ((o as THREE.Mesh).isMesh && o.userData.outline) o.visible = detail === 'high'; });
    root.add(model.group);
    hit.length = 0; hit.push(body);
    censor.set(bare, { size: rig.build.size, shoulders: shoulders, hips: rig.build.hips, waist: rig.build.waist, sex: sex === 'female' ? 'f' : 'm' }, look.skin);
    mute();

    /** the shoes, and whatever stands off the body: skirt, coat tails, hood, scarf */
    function extras(body: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3) {
      const sh = d.shoe, fit = sex === 'female' ? 0.88 : 0.96, tall = 0.82 + (sh.hgt - 1) * 0.45;
      for (const s of ['l', 'r']) {
        const x = at(`foot_${s}`).x, w = fit * (0.94 + (sh.w - 1) * 0.5), len = fit * (0.96 + (sh.len - 1) * 0.6);
        const upper = solid(shoeGeo().scale(w, tall, len), sh.col, 0.08); upper.position.set(x, 0.0425 * tall + 0.012, -0.01); pin(body, `foot_${s}`, upper);
        const sole = solid(shoeGeo().scale(1.03 * w, 0.18, 1.01 * len), sh.sole); sole.position.set(x, 0.009, -0.01); pin(body, `foot_${s}`, sole);
      }
      if (d.skirt) made.push(skirtMesh(body, at, d.skirt, false, null));
      if (d.tail) made.push(skirtMesh(body, at, d.tail, true, d.skirt));
      const neck = at('neck_01'), r = sex === 'female' ? 0.88 : 1;
      if (d.hood) { const h = solid(new THREE.SphereGeometry(0.082, 18, 12), d.hood); h.scale.set(1.5 * r, 0.8, 0.85); h.position.set(0, neck.y - 0.035, neck.z - 0.085); pin(body, 'spine_03', h); }
      if (d.scarf) {
        const ring = solid(new THREE.TorusGeometry(0.064 * r, 0.027, 10, 22), d.scarf); ring.rotation.x = Math.PI / 2 - 0.3; ring.position.set(0, neck.y + 0.005, neck.z + 0.012); pin(body, 'spine_03', ring);
        // the loose end lies on whatever the chest is wearing
        const p = body.geometry.getAttribute('position'), front = (y: number) => { let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - 0.04) < 0.05 && Math.abs(p.getY(i) - y) < 0.03) z = Math.max(z, p.getZ(i)); return z; };
        const top = neck.y - 0.02, low = neck.y - 0.24, strip = new THREE.BoxGeometry(0.064, top - low, 0.014, 1, 8, 1), q = strip.getAttribute('position');
        for (let i = 0; i < q.count; i++) { const y = q.getY(i) + (top + low) / 2; q.setXYZ(i, q.getX(i) + 0.038, y, q.getZ(i) + Math.max(front(y), front(y - 0.03)) + 0.016); }
        strip.computeVertexNormals(); pin(body, 'spine_03', solid(strip, d.scarf));
      }
    }
  }

  /** the mechanic's goggles and headset, and the hair and beard styles that have no model in the pack */
  function gearAndHair(body: THREE.SkinnedMesh, at: (n: string) => THREE.Vector3, b: Body) {
    const fit = (k = 1) => { const g = new THREE.Group(), s = V(b.skull.r.x / 0.15, b.skull.r.y / 0.17, b.skull.r.z / 0.158).multiplyScalar(k); g.scale.copy(s); g.position.set(b.skull.c.x, b.skull.c.y - 0.17 * s.y, b.skull.c.z); g.userData.mine = true; return g; };
    const onHead = fit(1.02), extra: THREE.Object3D[] = [];
    if (!HAIR[rig.hairStyle] && rig.hairStyle !== 'bald') extra.push(rig.hair.clone());
    if (sex === 'female' && rig.beardStyle !== 'none' && rig.beardStyle !== 'stubble') extra.push(rig.beard.clone());
    for (const e of extra) e.traverse((o) => { o.userData.mine = true; o.layers.enableAll(); if ((o as THREE.Mesh).isMesh) o.userData.shared = true; });
    if (extra.length) { onHead.add(...extra); pin(body, 'Head', onHead); }
    if (opts.gear === false) return;
    const goggles = fit(1.04); for (const o of rig.gear) if (o.parent === head) { const c = o.clone(); c.traverse((q) => { q.userData.mine = q.userData.shared = true; q.layers.enableAll(); q.visible = true; }); goggles.add(c); }
    pin(body, 'Head', goggles);
    const set = new THREE.Group(), neck = at('neck_01'); set.scale.setScalar(0.68); set.position.set(0, neck.y - 0.5 * 0.68 - 0.012, neck.z - 0.004);
    for (const o of rig.gear) if (o.parent === torso) { const c = o.clone(); c.traverse((q) => { q.userData.mine = q.userData.shared = true; q.layers.enableAll(); q.visible = true; }); set.add(c); }
    pin(body, 'spine_03', set);
  }

  function scrap() {
    if (!model) return;
    root.remove(model.group);
    model.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || o.userData.shared) return; m.geometry.dispose(); if ((m.material as THREE.MeshToonMaterial).isMeshToonMaterial) (m.material as THREE.Material).dispose(); });
    cloth?.dispose(); cloth = null;
    for (const o of made) ((o as THREE.Mesh).material as THREE.MeshToonMaterial).map?.dispose();
    made = []; model = null;
  }

  /** hand the rig's solved joints to the body */
  const follow: Follow = { pelvis: { x: 0, y: 0, yaw: 0, roll: 0 }, torso: { p: V(), q: new THREE.Quaternion() }, head: new THREE.Quaternion(), legs: [0, 1].map(() => ({ hip: V(), knee: V(), ankle: V(), foot: new THREE.Quaternion() })), arms: [0, 1].map(() => ({ shoulder: V(), elbow: V(), wrist: V(), hang: true, grip: false })) };
  function pose(f: Parameters<typeof fig.animate>[0] | null) {
    build();
    const m = model!;
    follow.pelvis = rig.pelvis; follow.torso.p.copy(torso.position); follow.torso.q.copy(torso.quaternion); follow.head.copy(head.quaternion);
    rig.legs.forEach((l, i) => { const j = rig.legJ[i]; if (!j) return; const o = follow.legs[i]; o.hip.copy(j.hip); o.knee.copy(j.mid); o.ankle.copy(j.end); o.foot.copy(l.foot.quaternion); });
    rig.arms.forEach((a, i) => {
      const o = follow.arms[i], goal = f ? (i ? f.armL : f.armR) : null, place = (v: THREE.Vector3, to: THREE.Vector3) => to.copy(v).applyQuaternion(torso.quaternion).add(torso.position);
      place(a.up.position, o.shoulder); place(a.fo.position, o.elbow); place(a.hand.position, o.wrist);
      o.hang = !goal || goal.kind === 'rest'; o.grip = !!goal && (GRIPS.has(goal.kind) || (i === 0 && f!.prop === 'can'));
    });
    root.updateMatrixWorld(true);
    const calm = detail === 'high' && opts.gear === false;
    m.follow(follow, f?.face ?? MOODS[f ? (f.mood === 'focused' && calm ? 'calm' : f.mood) : 'calm'], f?.blink ?? 0);
    // the anchors other code reads
    const local = (name: string, to: THREE.Vector3) => root.worldToLocal(m.bone(name).getWorldPosition(to));
    local('Head', face.position).y -= 0.05;
    local('pelvis', hips.position); hips.quaternion.setFromEuler(new THREE.Euler(0, follow.pelvis.yaw, follow.pelvis.roll, 'YXZ'));
    local('spine_03', chest.position).y -= 0.08; chest.quaternion.copy(torso.quaternion);
  }

  const stand = () => { fig.animate({ t: 0, dt: 1, seed: 1, speed: 0, phase: 0, lean: 0, armL: { kind: 'rest' }, armR: { kind: 'rest' }, look: null, mood: 'focused', blink: 0, gesture: null }); pose(null); };
  mute(); stand();

  return {
    group: fig.group, get size() { return fig.size; },
    setBuild(b: Parameters<typeof fig.setBuild>[0]) { fig.setBuild(b); sex = b.sex === 'f' ? 'female' : 'male'; shoulders = b.shoulders ?? 1; },
    dress(w: Parameters<typeof fig.dress>[0], pal?: Parameters<typeof fig.dress>[1]) { fig.dress(w, pal); },
    get wearing() { return fig.wearing; },
    /** no clothes (the shower): rebuilt at once, so there is never a frame without the censor */
    undress(on: boolean) { if (on === fig.bare) return; fig.undress(on); stand(); },
    get bare() { return fig.bare; },
    recolour(suit: string, suitD: string) { fig.recolour(suit, suitD); },
    restyle(o: Parameters<typeof fig.restyle>[0]) { fig.restyle(o); if (o.skin) look.skin = o.skin; if (o.hairColour) look.hair = o.hairColour; if (o.iris) look.iris = o.iris; mute(); },
    /** an object standing where the head is */
    head: () => face,
    setDetail(dl: 'high' | 'low') { if (dl === detail) return; detail = dl; model?.group.traverse((o) => { if (o.userData.outline) o.visible = dl === 'high'; }); },
    get detail() { return detail; },
    joints: fig.joints,
    hit,
    animate(f: Parameters<typeof fig.animate>[0]) { fig.animate(f); pose(f); censor.tick(f.t); },
    /** true: this face can shape its mouth for speech */
    shapes: true,
    rig,
  };
}

/** the pack has one beard: the other styles are it, trimmed */
function shapeBeard(geo: THREE.BufferGeometry, style: string, marks: { slit: number; corner: number }, skull: THREE.Vector3) {
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  if (style === 'short') {
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), low = clamp((skull.y - 0.075 - y) / 0.06, 0, 1); p.setXYZ(i, p.getX(i) * (1 - 0.015 - 0.08 * low), y + 0.022 * low, p.getZ(i) - 0.0015 - 0.007 * low); }
  } else if (style === 'moustache' || style === 'goatee') {
    const ix = geo.getIndex()!.array, keep: number[] = [];
    for (let i = 0; i < ix.length; i += 3) {
      const v = [ix[i], ix[i + 1], ix[i + 2]], x = v.reduce((s, k) => s + p.getX(k), 0) / 3, y = v.reduce((s, k) => s + p.getY(k), 0) / 3, z = v.reduce((s, k) => s + p.getZ(k), 0) / 3;
      if (z > skull.z + 0.02 && Math.abs(x) < marks.corner + (style === 'goatee' ? 0.002 : 0.014) && (style === 'goatee' ? y < marks.slit + 0.026 : y > marks.slit - 0.001 && y < marks.slit + 0.026)) keep.push(...v);
    }
    geo.setIndex(keep);
  }
}

/** a shadow of stubble painted on the jaw and upper lip */
function stubbleOn(data: Uint8Array, b: Body, pack: Pack, marks: { slit: number; corner: number; ey: number }, col: THREE.Color) {
  const mesh = pack.scene.getObjectByName('body') as THREE.SkinnedMesh, pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv'), ix = mesh.geometry.getIndex()!.array, N = Math.round(Math.sqrt(data.length / 4));
  const share = (i: number) => {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), top = marks.slit + 0.022 + 0.05 * sm(0.03, 0.065, Math.abs(x));
    if (y > top || y < marks.slit - 0.075 || z < b.skull.c.z - 0.005) return 0;
    return Math.abs(x) < marks.corner && Math.abs(y - marks.slit) < 0.011 ? 0 : 0.34 * sm(marks.slit - 0.075, marks.slit - 0.055, y);
  };
  const ink = [col.r * 255, col.g * 255, col.b * 255];
  for (let t = 0; t < ix.length; t += 3) {
    const v = [ix[t], ix[t + 1], ix[t + 2]], a = v.map(share); if (!a.some((q) => q > 0)) continue;
    const u = v.map((k) => uv.getX(k) * N - 0.5), w = v.map((k) => uv.getY(k) * N - 0.5), den = (u[1] - u[0]) * (w[2] - w[0]) - (u[2] - u[0]) * (w[1] - w[0]); if (Math.abs(den) < 1e-9) continue;
    for (let y = Math.floor(Math.min(...w)); y <= Math.ceil(Math.max(...w)); y++) for (let x = Math.floor(Math.min(...u)); x <= Math.ceil(Math.max(...u)); x++) {
      const p = ((x - u[0]) * (w[2] - w[0]) - (u[2] - u[0]) * (y - w[0])) / den, q = ((u[1] - u[0]) * (y - w[0]) - (x - u[0]) * (w[1] - w[0])) / den, r = 1 - p - q;
      if (p < 0 || q < 0 || r < 0 || x < 0 || y < 0 || x >= N || y >= N) continue;
      const alpha = r * a[0] + p * a[1] + q * a[2], k = (y * N + x) * 4; if (data[k + 3] || alpha < 0.02) continue;
      // speckled, so it reads as stubble rather than paint
      if (((x * 7 + y * 13) % 5) < 2) { data[k] = ink[0]; data[k + 1] = ink[1]; data[k + 2] = ink[2]; data[k + 3] = 255; }
    }
  }
}
