/**
 * Skirts and coat tails that hang on the body as it is posed.
 *
 * Each ring of cloth is stretched round both legs like a band: it takes the hips' shape at the top, follows the thighs' line below, and when one leg steps out only
 * the cloth over that leg is drawn with it. Sitting, it lies along the thighs. It is worked out each frame from where the leg bones are.
 */
import * as THREE from 'three';
import { paintCanvas, type PartSpec } from './dress.ts';
import { toon } from './toon.ts';
import { skirtHemY, skirtR, type Skirt } from './wardrobe.ts';

const SPEC: PartSpec = { zone: 'skirt', y0: -0.95, y1: 0.09, w: 512, h: 256, rad: 0.2 };
const N = 22, S = 48, TOP = 0.075;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SIN = Array.from({ length: S + 1 }, (_, j) => Math.sin((j / S - 0.5) * Math.PI * 2)), COS = Array.from({ length: S + 1 }, (_, j) => Math.cos((j / S - 0.5) * Math.PI * 2));

/** a point a given distance down a leg (hip, knee, ankle), and which way the leg is heading there */
function along(leg: THREE.Vector3[], d: number, at: THREE.Vector3, dir: THREE.Vector3) {
  const thigh = leg[0].distanceTo(leg[1]), shin = leg[1].distanceTo(leg[2]), a = leg[1].clone().sub(leg[0]).divideScalar(thigh), b = leg[2].clone().sub(leg[1]).divideScalar(shin);
  if (d <= thigh) at.copy(leg[0]).addScaledVector(a, d); else at.copy(leg[1]).addScaledVector(b, d - thigh);
  dir.copy(a).lerp(b, sm(thigh - 0.07, thigh + 0.07, d));
}

export interface Drape { mesh: THREE.Mesh; update(): void }
/** `body` must be standing as modelled, with its clothes already fitted; `over` is a skirt that a coat's tails go outside */
export function drape(group: THREE.Object3D, body: THREE.SkinnedMesh, sk: Skirt, tail: boolean, over: Skirt | null): Drape {
  group.updateMatrixWorld(true);
  const bone = (n: string) => body.skeleton.bones.find((b) => b.name === n)!;
  const local = (o: THREE.Object3D, to = V()) => group.worldToLocal(o.getWorldPosition(to));
  const legsOf = () => (['l', 'r'] as const).map((s) => [local(bone(`thigh_${s}`)), local(bone(`calf_${s}`)), local(bone(`foot_${s}`))]);
  const rest = legsOf(), pos = body.geometry.getAttribute('position'), pelvisY = local(bone('pelvis')).y, thighY = rest[0][0].y, kneeY = rest[0][1].y, armX = Math.abs(local(bone('upperarm_l')).x);
  const world = (y: number) => (y >= 0 ? pelvisY + y : thighY + y * ((thighY - kneeY) / 0.44) + 0.02 * sm(-0.3, 0, y));
  const hemY = skirtHemY(sk, tail);
  // each row: how far down the leg it is, and for each leg its middle there and how far it reaches in every direction
  const rows = Array.from({ length: N + 1 }, (_, i) => {
    const y = TOP + (hemY - TOP) * (i / N), wy = world(y), d = thighY - wy;
    const legs = [1, -1].map((side, l) => {
      let near: number[] = [];
      for (let half = 0.035; near.length < 12 && half < 0.12; half += 0.02) { near = []; for (let k = 0; k < pos.count; k++) if (Math.abs(pos.getY(k) - wy) < half && pos.getX(k) * side >= -0.004 && Math.abs(pos.getX(k)) < armX + 0.09) near.push(k); }
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
      for (const k of near) { x0 = Math.min(x0, pos.getX(k)); x1 = Math.max(x1, pos.getX(k)); z0 = Math.min(z0, pos.getZ(k)); z1 = Math.max(z1, pos.getZ(k)); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, reach = Float32Array.from({ length: S + 1 }, (_, j) => near.reduce((m, k) => Math.max(m, (pos.getX(k) - cx) * SIN[j] + (pos.getZ(k) - cz) * COS[j]), 0.02));
      const bonePt = V(), dir = V(); along(rest[l], Math.max(0, d), bonePt, dir);
      return { ox: cx - bonePt.x, oz: cz - bonePt.z, reach };
    });
    return { y, wy, d, legs };
  });
  // even out the rows, only ever outwards, so the hem and sides don't come out lumpy
  for (let pass = 0; pass < 3; pass++) for (let l = 0; l < 2; l++) { const was = rows.map((r) => r.legs[l].reach.slice()); for (let i = 1; i < N; i++) for (let j = 0; j <= S; j++) rows[i].legs[l].reach[j] = Math.max(was[i][j], (was[i - 1][j] + 2 * was[i][j] + was[i + 1][j]) / 4); }
  // the shape it keeps as it falls below the thighs: it follows their line a little way, then hangs
  const held = rows.reduce((a, r) => (Math.abs(r.d - 0.17) < Math.abs(a.d - 0.17) ? r : a));
  const holdR = Float32Array.from({ length: S + 1 }, (_, j) => Math.max(...held.legs.map((l, i) => (rest[i][0].x + l.ox) * SIN[j] + l.oz * COS[j] + l.reach[j])));

  const count = (N + 1) * (S + 1), out = new Float32Array(count * 3), uv = new Float32Array(count * 2), ix: number[] = [];
  rows.forEach((r, i) => { for (let j = 0; j <= S; j++) uv.set([j / S, (clamp(r.y, SPEC.y0, SPEC.y1) - SPEC.y0) / (SPEC.y1 - SPEC.y0)], (i * (S + 1) + j) * 2); });
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { if (tail && (j === S / 2 || j === S / 2 - 1)) continue; const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } // a coat's tails part at the front
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  const map = new THREE.CanvasTexture(paintCanvas(SPEC, sk.ops, '', false, 2, 0.4)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mesh = new THREE.Mesh(geo, toon({ color: '#ffffff', map, spec: 0, person: true, side: THREE.DoubleSide, alphaTest: 0.5 }));
  mesh.castShadow = true; mesh.frustumCulled = false; group.add(mesh);

  const pelvis = bone('pelvis'), bind = pelvis.matrixWorld.clone().premultiply(group.matrixWorld.clone().invert()).invert(), move = new THREE.Matrix4();
  const legAt = [V(), V()], dirs = [V(), V()], mid = V(), axis = V(), X = V(), Z = V(), e = V(), p = V(), q = V();
  const update = () => {
    group.updateMatrixWorld(true);
    const legs = legsOf();
    move.copy(group.matrixWorld).invert().multiply(pelvis.matrixWorld).multiply(bind); // how the hips have moved from standing
    const across = V(1, 0, 0).transformDirection(move);
    rows.forEach((r, i) => {
      const d = Math.max(0, r.d), wrap = sm(-0.03, 0.09, r.d); // above the hip joints the cloth rides the hips; below, the legs have it
      legs.forEach((leg, l) => along(leg, d, legAt[l], dirs[l]));
      mid.copy(legAt[0]).add(legAt[1]).multiplyScalar(0.5); axis.copy(dirs[0]).add(dirs[1]).normalize();
      X.copy(across).addScaledVector(axis, -across.dot(axis)).normalize(); Z.crossVectors(axis, X);
      const bend = clamp(1 + axis.y, 0, 1); // 0 standing, 1 with the thighs level: sat on, the back of the cloth is pressed flat
      const room = tail ? 0.003 + 0.026 * sm(0, 0.11, TOP - r.y) : 0.011 + 0.006 * sm(0.05, 0.3, r.d); // a coat's tails start flush with the coat above
      const flare = (skirtR(r.y, hemY, sk.flare) - skirtR(TOP, hemY, sk.flare)) * sm(0.08, 0.34, r.d), under = over ? (skirtR(r.y, skirtHemY(over, false), over.flare) - skirtR(TOP, skirtHemY(over, false), over.flare)) * sm(0.08, 0.34, r.d) : 0;
      const spread = Math.max(flare, under) * 0.5 * (1 - 0.85 * bend), hang = sk.flare > 0.02 ? sm(0.17, 0.3, r.d) * (1 - bend) : 0;
      for (let j = 0; j <= S; j++) {
        e.copy(X).multiplyScalar(SIN[j]).addScaledVector(Z, COS[j]);
        let far = 0, stand = -9;
        const press = 1 - 0.5 * bend * Math.max(0, -COS[j]);
        for (let l = 0; l < 2; l++) {
          const leg = r.legs[l];
          q.copy(legAt[l]).addScaledVector(X, leg.ox).addScaledVector(Z, leg.oz).sub(mid);
          far = Math.max(far, q.dot(e) + leg.reach[j] * press);
          stand = Math.max(stand, (rest[l][0].x + leg.ox) * SIN[j] + leg.oz * COS[j] + leg.reach[j]);
        }
        if (hang > 0) far += Math.max(0, holdR[j] * 0.97 - stand) * hang; // where the leg narrows the cloth does not follow it in
        p.copy(mid).addScaledVector(e, far + room + spread);
        if (wrap < 1) { // its place on the hips
          const a = r.legs[0], b = r.legs[1], cx = (rest[0][0].x + a.ox + rest[1][0].x + b.ox) / 2, cz = rest[0][0].z + (a.oz + b.oz) / 2;
          const rr = Math.max((rest[0][0].x + a.ox - cx) * SIN[j] + (rest[0][0].z + a.oz - cz) * COS[j] + a.reach[j], (rest[1][0].x + b.ox - cx) * SIN[j] + (rest[1][0].z + b.oz - cz) * COS[j] + b.reach[j]) * press + room + spread;
          q.set(cx + SIN[j] * rr, r.wy, cz + COS[j] * rr).applyMatrix4(move); p.lerp(q, 1 - wrap);
        }
        p.toArray(out, (i * (S + 1) + j) * 3);
      }
    });
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    const n = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= N; i++) { const a = i * (S + 1), b = a + S; e.fromBufferAttribute(n, a).add(p.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, e.x, e.y, e.z); n.setXYZ(b, e.x, e.y, e.z); }
  };
  update();
  return { mesh, update };
}
