import * as THREE from 'three';
import { createMechanic } from './figure.ts';
import { avatarsReady, createAvatar } from './avatar.ts';
import { characterOutline, outlineHull, skinnedHull, toon } from './toon.ts';
import { paintTexture, type PartSpec } from './dress.ts';
import { createCensor } from './censor.ts';
import { skirtHemY, skirtR, type Op, type Skirt } from './wardrobe.ts';
import { HIP_Z, STAND_HIP } from './pose.ts';
import * as L from './bodyloft.ts';

/**
 * A person with a smooth skinned body (the player, the mechanic and all the staff).
 *
 * The head, face, hair, gestures and the IK rig come from figure.ts, which draws no body of its own.
 * This file draws the body instead: ONE skinned mesh (torso with a shaped chest, waist, hips and seat; tapering legs and arms; hands) driven by 14 bones that copy the rig's solved joints
 * every frame, so knees, elbows and the waist bend smoothly. Clothes come in two layers, as in VRoid or Fortnite characters:
 *   inner  - shirts, trousers, socks and gloves are painted on the skin (the same painter and the same pictures as before);
 *   outer  - a jacket, its sleeves, skirts and coat tails are separate shells over the top, pushed out from the body and skinned to the same bones, so cloth stands off the skin and a
 *            skirt hangs from the waist and follows the thighs.
 * Detail 'low' uses fewer rings and segments; the ink is a skinned back-face hull (toon.ts).
 */
const TY = STAND_HIP + 0.02, SHY = 0.44, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NECK_Y = 0.535;
const SPEC: Record<string, PartSpec> = {
  torso: { zone: 'torso', y0: L.SPEC_Y.torso[0], y1: L.SPEC_Y.torso[1], w: 256, h: 256, rad: 0.17 }, arm: { zone: 'arm', y0: 0, y1: L.SPEC_Y.arm[1], w: 64, h: 160, rad: 0.05 }, leg: { zone: 'leg', y0: 0, y1: L.SPEC_Y.leg[1], w: 96, h: 224, rad: 0.07 },
  skirt: { zone: 'skirt', y0: -0.95, y1: 0.09, w: 256, h: 128, rad: 0.2 },
};
const sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** the bind-pose orientation of a limb (down, outward), so a bone's rotation is the rig's rotation minus this */
const bindInv = (s: number) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(0, 0, s), v3(0, -1, 0), v3(s, 0, 0))).invert();

export type PersonOpts = NonNullable<Parameters<typeof createMechanic>[0]>;
export function createPerson(opts: PersonOpts = {}): Person {
  // the new bodies once they have loaded (main.ts); the older drawn figure only where they cannot be (the tests run without a browser)
  return avatarsReady() ? (createAvatar(opts) as unknown as Person) : createDrawnPerson(opts);
}
function createDrawnPerson(opts: PersonOpts) {
  const fig = createMechanic(opts), rig = fig.rig, { root, torso } = rig, A = rig.A, B = rig.B, T = rig.T;
  // ---- skeleton
  const mk = (parent: THREE.Object3D) => { const b = new THREE.Bone(); parent.add(b); return b; };
  const bones: THREE.Bone[] = [];
  const set = (i: number, parent: THREE.Object3D) => (bones[i] = mk(parent));
  set(L.BONE.hips, root); set(L.BONE.spine, torso); set(L.BONE.chest, torso); set(L.BONE.neck, torso);
  for (const [up, fo, ha] of [[L.BONE.upL, L.BONE.foL, L.BONE.haL], [L.BONE.upR, L.BONE.foR, L.BONE.haR]]) { set(up, torso); set(fo, torso); set(ha, torso); }
  for (const [th, sh] of [[L.BONE.thL, L.BONE.shL], [L.BONE.thR, L.BONE.shR]]) { set(th, root); set(sh, root); }
  const skeleton = new THREE.Skeleton(bones), bindM = new THREE.Matrix4();
  const frame = (): L.Frame3 => ({ size: rig.build.size, shoulders: rig.build.shoulders, hips: rig.build.hips, waist: rig.build.waist, sex: rig.build.sex });
  /** put every bone in its bind pose (straight limbs, no lean) for the current frame, and recompute the inverse bind matrices */
  const bind = () => {
    const f = frame(), sx = 0.2 * f.shoulders, hx = 0.095 * f.hips;
    torso.position.set(0, TY, 0); torso.rotation.set(0, 0, 0);
    for (const b of bones) { b.quaternion.identity(); b.scale.set(1, 1, 1); }
    bones[L.BONE.hips].position.set(0, STAND_HIP, 0); bones[L.BONE.spine].position.set(0, 0, 0); bones[L.BONE.chest].position.set(0, 0.22, 0); bones[L.BONE.neck].position.set(0, 0.5, 0);
    for (const s of [1, -1]) {
      const [up, fo, ha, th, sh] = s > 0 ? [L.BONE.upL, L.BONE.foL, L.BONE.haL, L.BONE.thL, L.BONE.shL] : [L.BONE.upR, L.BONE.foR, L.BONE.haR, L.BONE.thR, L.BONE.shR];
      bones[up].position.set(s * sx, SHY, 0); bones[fo].position.set(s * sx, SHY - A, 0); bones[ha].position.set(s * sx, SHY - A - B, 0);
      bones[th].position.set(s * hx, STAND_HIP, HIP_Z); bones[sh].position.set(s * hx, STAND_HIP - T, HIP_Z);
    }
    fig.group.updateMatrixWorld(true); skeleton.calculateInverses(); bindM.copy(root.matrixWorld); // the meshes are root's children with no transform of their own, so their world matrix is root's
  };

  // ---- materials (one per painted picture)
  const cloth = () => { const m = toon({ color: '#ffffff', spec: 0, rim: 0.1 }); return m; };
  const body = { torso: cloth(), arm: cloth(), leg: cloth() }, shell = { torso: cloth(), arm: cloth(), skirt: cloth(), tail: cloth() };
  const setMap = (m: THREE.MeshToonMaterial, spec: PartSpec, ops: Op[], skin: string) => { m.map?.dispose(); m.map = paintTexture(spec, ops, skin, rig.build.sex === 'f'); m.needsUpdate = true; };
  const bodyMesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), [body.torso, body.arm, body.leg]), shellMesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), [shell.torso, shell.arm, shell.skirt, shell.tail]);
  for (const m of [bodyMesh, shellMesh]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; root.add(m); }
  bodyMesh.userData.person = shellMesh.userData.person = true;

  let detail: 'high' | 'low' = 'high';
  const toGeo = (g: L.Geo, groups: [number, number, number][]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(g.si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(g.sw, 4)); geo.setIndex(g.idx);
    for (const [s, c, m] of groups) if (c > 0) geo.addGroup(s, c, m);
    return geo;
  };
  const swap = (mesh: THREE.SkinnedMesh, geo: THREE.BufferGeometry | null) => {
    for (const c of [...mesh.children]) if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).userData.outline) { mesh.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    mesh.geometry.dispose(); mesh.visible = !!geo; if (!geo) { mesh.geometry = new THREE.BufferGeometry(); return; }
    mesh.geometry = geo; mesh.bind(skeleton, bindM); mesh.add(skinnedHull(geo, mesh));
  };

  const build = () => {
    const d = rig.dressed, f = frame(), fit = rig.fit, skin = rig.skin, hi = detail === 'high', female = f.sex === 'f';
    const rs = hi ? { torso: 0.0225, limb: 0.03, leg: 0.035, seg: 28, lseg: 18 } : { torso: 0.05, limb: 0.07, leg: 0.08, seg: 16, lseg: 10 };
    const vT = (t: number) => (t - SPEC.torso.y0) / (SPEC.torso.y1 - SPEC.torso.y0);
    // ---- the skin layer: torso, arms, legs
    const g = L.emptyGeo(), grp: [number, number, number][] = [];
    const innerFit = { ...fit };
    const [a0, ac] = L.loft(g, { rings: L.torsoRings(f, innerFit, rs.torso, TY), seg: rs.seg, mode: 'torso', side: 1, n: 2.4, weights: (t) => L.torsoW(t), uv: (u, t) => [u, vT(t)], post: L.bustPost(female, TY) }); grp.push([a0, ac, 0]);
    let s1 = g.idx.length;
    for (const s of [1, -1]) L.loft(g, { rings: L.armRings(f, innerFit, s, rs.limb, TY + SHY), seg: rs.lseg, mode: 'limb', side: s, weights: (t) => L.armW(t, s > 0), uv: (u, t) => [u, t / SPEC.arm.y1] });
    grp.push([s1, g.idx.length - s1, 1]); s1 = g.idx.length;
    // under a skirt or coat the top of each thigh cannot be seen, so it is not drawn (nothing to poke through the cloth)
    const depth = -Math.min(d.skirt ? skirtHemY(d.skirt, false) : 0, d.tail ? skirtHemY(d.tail, true) : 0) - 0.02, from = depth < 0.14 ? 0 : Math.min(T - 0.04, depth - 0.07);
    for (const s of [1, -1]) L.loft(g, { rings: L.legRings(f, innerFit, s, rs.leg, STAND_HIP, from), seg: rs.lseg, mode: 'limb', side: s, weights: (t) => L.legW(t, s > 0), uv: (u, t) => [u, t / SPEC.leg.y1] });
    grp.push([s1, g.idx.length - s1, 2]);
    const beltOps: Op[] = d.belt ? [{ z: 'torso', k: 'band', y0: 0.015, y1: 0.065, col: d.belt.col }, { z: 'torso', k: 'band', y0: 0.02, y1: 0.06, col: '#c9ced8', az: 0, hw: 9 }, { z: 'torso', k: 'band', y0: 0.03, y1: 0.05, col: d.belt.col, az: 0, hw: 5 }] : [];
    const armOps: Op[] = [...d.inner.arm, ...(d.glove ? [{ z: 'arm', k: 'band', y0: 0.53, y1: 0.7, col: d.glove } as Op] : [])];
    setMap(body.torso, SPEC.torso, [...d.inner.torso, ...beltOps], skin); setMap(body.arm, SPEC.arm, armOps, skin); setMap(body.leg, SPEC.leg, d.inner.leg, skin);
    swap(bodyMesh, toGeo(g, grp));

    // ---- the outer layer: a jacket and its sleeves, a skirt, a coat tail
    const o = d.outer, sg = L.emptyGeo(), sgrp: [number, number, number][] = [];
    if (o.on) {
      const off = 0.013 + Math.max(0, o.fit - 1) * 0.12, hem = Math.min(0.2, Math.max(-0.14, o.hem)), st = sg.idx.length;
      L.loft(sg, { rings: L.torsoRings(f, innerFit, rs.torso, TY, hem, NECK_Y, off), seg: rs.seg, mode: 'torso', side: 1, n: 2.4, weights: (t) => L.torsoW(t), uv: (u, t) => [u, vT(t)], post: L.bustPost(female, TY, off) });
      sgrp.push([st, sg.idx.length - st, 0]);
      if (o.sleeve > 0) { const s2 = sg.idx.length; for (const s of [1, -1]) L.loft(sg, { rings: L.armRings(f, innerFit, s, rs.limb, TY + SHY, L.ARM[0][0], Math.min(o.sleeve, 0.53), off), seg: rs.lseg, mode: 'limb', side: s, weights: (t) => L.armW(t, s > 0), uv: (u, t) => [u, t / SPEC.arm.y1] }); sgrp.push([s2, sg.idx.length - s2, 1]); }
      setMap(shell.torso, SPEC.torso, o.torso, skin); setMap(shell.arm, SPEC.arm, o.arm, skin);
    }
    const sk: Skirt | null = d.skirt, tl: Skirt | null = d.tail, skHem = sk ? skirtHemY(sk, false) : 0;
    const skirtRings = (hemY: number, flare: number, inner?: { hemY: number; flare: number }, out = 0, r0 = 0.17): L.Ring[] => {
      const rAt = (y: number) => { let r = skirtR(y, hemY, flare, r0); if (inner) r = Math.max(r, skirtR(y, inner.hemY, inner.flare) + 0.012); return r + out; };
      const w = L.torsoAt(f, innerFit, 0.075), h = L.torsoAt(f, innerFit, -0.05), wx = w.rx + 0.01 + out, wz = w.rz + 0.008 + out, hx = h.rx + 0.012 + out, hz = h.rz + 0.01 + out, N = hi ? 14 : 8, rings: L.Ring[] = [];
      for (let i = 0; i <= N; i++) {
        const y = 0.075 + (hemY - 0.075) * (i / N), dd = 0.075 - y, a = sm(dd / 0.075), s = sm((dd - 0.075) / 0.25), bx = wx + (hx - wx) * a, bz = wz + (hz - wz) * a;
        const ext = rAt(y) - (r0 + out); rings.push({ t: y, y: TY + y, cx: 0, rx: bx + (Math.max(bx, hx + ext * f.hips) - bx) * s, rz: bz + (Math.max(bz, hz + ext * 0.8) - bz) * s, cz: 0.012 * s });
      }
      return rings;
    };
    const skirtLoft = (rings: L.Ring[]) => { const st = sg.idx.length; L.loft(sg, { rings, seg: hi ? 28 : 16, mode: 'torso', side: 1, n: 2, weights: (t, x) => L.skirtW(t, x), uv: (u, t) => [u, (t - SPEC.skirt.y0) / (SPEC.skirt.y1 - SPEC.skirt.y0)] }); return [st, sg.idx.length - st] as const; };
    if (sk) { const [a, c] = skirtLoft(skirtRings(skHem, sk.flare)); sgrp.push([a, c, 2]); setMap(shell.skirt, SPEC.skirt, sk.ops, skin); }
    if (tl) { const [a, c] = skirtLoft(skirtRings(skirtHemY(tl, true), tl.flare, sk ? { hemY: skHem, flare: sk.flare } : undefined, 0.012, 0.145)); sgrp.push([a, c, 3]); setMap(shell.tail, SPEC.skirt, tl.ops, skin); }
    swap(shellMesh, sg.idx.length ? toGeo(sg, sgrp) : null);
  };
  /** rebuild after a change of frame (bones move: re-bind) or of clothes and skin (geometry and pictures only) */
  const rebuild = (rebind: boolean) => { if (rebind) bind(); build(); cover(); };
  bind(); build();
  // ---- the pixel censor: only there while the person has no clothes on
  const censor = createCensor(bones[L.BONE.hips], bones[L.BONE.chest]);
  const cover = () => censor.set(fig.bare, frame(), rig.skin);

  const QL = bindInv(1), QR = bindInv(-1), tmp = new THREE.Quaternion(), headRot = fig.head().rotation;
  const follow = (b: THREE.Bone, src: THREE.Object3D, inv: THREE.Quaternion) => { b.position.copy(src.position); b.quaternion.copy(src.quaternion).multiply(inv); };
  /** copy the rig's solved joints onto the bones */
  const sync = (t: number, seed: number) => {
    { const pv = rig.pelvis; bones[L.BONE.hips].position.set(pv.x, torso.position.y - 0.02, 0); bones[L.BONE.hips].rotation.set(0, pv.yaw, pv.roll); } // the pelvis bobs, sways, turns and tilts (gait.ts); the chest bones follow the torso, so the waist twists between them
    const br = 1 + Math.sin(t * 1.6 + seed) * 0.012; bones[L.BONE.chest].scale.set(br, 1, br);
    bones[L.BONE.neck].rotation.set(headRot.x * 0.4, headRot.y * 0.4, headRot.z * 0.4);
    for (const a of rig.arms) { const left = a.s > 0, inv = left ? QL : QR, [up, fo, ha] = left ? [L.BONE.upL, L.BONE.foL, L.BONE.haL] : [L.BONE.upR, L.BONE.foR, L.BONE.haR]; follow(bones[up], a.up, inv); follow(bones[fo], a.fo, inv); bones[ha].position.copy(a.hand.position); bones[ha].quaternion.copy(a.fo.quaternion).multiply(inv); }
    for (const l of rig.legs) { const left = l.s > 0, inv = left ? QL : QR, [th, sh] = left ? [L.BONE.thL, L.BONE.shL] : [L.BONE.thR, L.BONE.shR]; follow(bones[th], l.th, inv); follow(bones[sh], l.sh, inv); }
    void tmp;
  };

  // ---- shoes: a shaped upper and a thin sole in place of the old boxes (they ride the rig's foot objects, which already carry the shoe size and the stride)
  const sp = (v: number, n: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);
  const WT = [[0, 0], [0.03, 0.026], [0.12, 0.039], [0.3, 0.042], [0.55, 0.049], [0.8, 0.047], [0.93, 0.036], [0.985, 0.016], [1, 0]], HT = [[0, 0.03], [0.04, 0.078], [0.14, 0.092], [0.26, 0.088], [0.42, 0.066], [0.6, 0.048], [0.85, 0.04], [0.97, 0.026], [1, 0]];
  const shoeGeo = (z0: number, z1: number, yb: number, hk: number, wk: number, grow: number) => {
    const K = 16, S = 18, pos: number[] = [], idx: number[] = [];
    for (let k = 0; k <= K; k++) { const t = k / K, z = z0 + (z1 - z0) * t, w = (L.profile(WT, t)[0] + (k > 0 && k < K ? grow : 0)) * wk, h = (L.profile(HT, t)[0] + (k > 0 && k < K ? grow : 0)) * hk;
      for (let j = 0; j < S; j++) { const a = (2 * Math.PI * j) / S; pos.push(w * sp(Math.cos(a), 2.6), yb + h * (0.5 + 0.5 * sp(Math.sin(a), 2.6)), z); } }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => (flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c));
    const build = (flip: boolean) => { idx.length = 0; for (let k = 0; k < K; k++) for (let j = 0; j < S; j++) { const a = k * S + j, b = k * S + ((j + 1) % S), c = (k + 1) * S + j, d = (k + 1) * S + ((j + 1) % S); quad(a, b, c, d, flip); } };
    build(false); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mid = (K >> 1) * S + (S >> 2); if (g.attributes.normal.getY(mid) < 0) { build(true); g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  };
  for (const l of rig.legs) {
    const foot = l.foot as THREE.Mesh, sole = foot.children.find((c) => (c as THREE.Mesh).isMesh && !(c as THREE.Mesh).userData.outline) as THREE.Mesh | undefined;
    for (const c of [...foot.children]) if ((c as THREE.Mesh).userData.outline) { foot.remove(c); (c as THREE.Mesh).geometry.dispose(); }
    foot.geometry.dispose(); foot.geometry = shoeGeo(-0.125, 0.125, -0.036, 1, 1, 0); const h = outlineHull([foot.geometry], characterOutline); if (h) foot.add(h);
    if (sole) { sole.geometry.dispose(); sole.geometry = shoeGeo(-0.128, 0.128, -0.047, 0.026 / 0.09, 1.04, 0.0); sole.position.set(0, 0, 0); }
  }

  return {
    group: fig.group, get size() { return fig.size; },
    setBuild(b: Parameters<typeof fig.setBuild>[0]) { fig.setBuild(b); rebuild(true); },
    dress(w: Parameters<typeof fig.dress>[0], pal?: Parameters<typeof fig.dress>[1]) { fig.dress(w, pal); rebuild(false); },
    get wearing() { return fig.wearing; },
    /** no clothes (the shower): the censor goes on in the same call, so there is never a frame without it */
    undress(on: boolean) { if (on === fig.bare) return; fig.undress(on); rebuild(false); },
    get bare() { return fig.bare; },
    recolour(suit: string, suitD: string) { fig.recolour(suit, suitD); rebuild(false); },
    restyle(o: Parameters<typeof fig.restyle>[0]) { fig.restyle(o); if (o.skin) rebuild(false); },
    head: fig.head,
    setDetail(dl: 'high' | 'low') { fig.setDetail(dl); if (dl !== detail) { detail = dl; rebuild(false); } },
    get detail() { return detail; },
    joints: fig.joints,
    hit: [bodyMesh, ...fig.hit] as THREE.Object3D[], // the body and the head; not the outer layer, which may be empty (an empty skinned mesh cannot be ray-tested)
    animate(f: Parameters<typeof fig.animate>[0]) { fig.animate(f); sync(f.t, f.seed); censor.tick(f.t); },
    rig, bodyMesh, shellMesh, bones,
  };
}
export type Person = ReturnType<typeof createDrawnPerson>;
