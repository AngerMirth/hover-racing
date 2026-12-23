import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/art/bodyloft.ts';
import { STAND_HIP } from '../src/art/pose.ts';

/** the skinned body's geometry rules (src/art/bodyloft.ts): valid skin weights, outward normals, a body that stands on the ground, and arms that hang clear of the torso */
const TY = STAND_HIP + 0.02, SHY = 0.44, FIT: L.Fit = { chest: 1, arm: 1, leg: 1, hips: 1 };
const FRAMES: [string, L.Frame3][] = [['male', { size: 1, shoulders: 1.05, hips: 0.98, waist: 1, sex: 'm' }], ['female', { size: 0.95, shoulders: 0.86, hips: 1.17, waist: 0.88, sex: 'f' }]];
function whole(f: L.Frame3) {
  const g = L.emptyGeo(), id = (t: number) => t;
  L.loft(g, { rings: L.torsoRings(f, FIT, 0.0225, TY), seg: 28, mode: 'torso', side: 1, n: 2.4, weights: L.torsoW, uv: (u, t) => [u, id(t)], post: L.bustPost(f.sex === 'f', TY) });
  for (const s of [1, -1]) L.loft(g, { rings: L.armRings(f, FIT, s, 0.03, TY + SHY), seg: 18, mode: 'limb', side: s, weights: (t) => L.armW(t, s > 0), uv: (u, t) => [u, t] });
  for (const s of [1, -1]) L.loft(g, { rings: L.legRings(f, FIT, s, 0.035, STAND_HIP), seg: 18, mode: 'limb', side: s, weights: (t) => L.legW(t, s > 0), uv: (u, t) => [u, t] });
  return g;
}
for (const [name, f] of FRAMES) {
  test(`${name}: skin weights are valid and sum to 1`, () => {
    const g = whole(f), n = g.pos.length / 3;
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = 0; k < 4; k++) { const b = g.si[i * 4 + k], w = g.sw[i * 4 + k]; assert.ok(b >= 0 && b < L.NBONES); assert.ok(w >= 0 && w <= 1 + 1e-9); sum += w; } assert.ok(Math.abs(sum - 1) < 1e-6, `vertex ${i} weights sum ${sum}`); }
    assert.ok(g.pos.every(Number.isFinite) && g.nrm.every(Number.isFinite));
  });
  test(`${name}: faces point outward and indices are valid`, () => {
    const lofts: [L.Ring[], number, 'torso' | 'limb', number][] = [[L.torsoRings(f, FIT, 0.0225, TY), 28, 'torso', 1], [L.armRings(f, FIT, 1, 0.03, TY + SHY), 18, 'limb', 1], [L.armRings(f, FIT, -1, 0.03, TY + SHY), 18, 'limb', -1], [L.legRings(f, FIT, 1, 0.035, STAND_HIP), 18, 'limb', 1], [L.legRings(f, FIT, -1, 0.035, STAND_HIP), 18, 'limb', -1]];
    for (const [rings, seg, mode, side] of lofts) {
      const g = L.emptyGeo(); L.loft(g, { rings, seg, mode, side, weights: () => [[0, 1]], uv: (u, t) => [u, t] }); const C = seg + 1, n = g.pos.length / 3; assert.ok(g.idx.every((i) => i >= 0 && i < n));
      let out = 0, tot = 0; for (let i = 0; i < n; i++) { const r = rings[Math.floor(i / C)]; if (r.rx < 0.02) continue; tot++; const l = Math.hypot(g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]); assert.ok(Math.abs(l - 1) < 1e-3); if ((g.pos[i * 3] - r.cx) * g.nrm[i * 3] + (g.pos[i * 3 + 2] - r.cz) * g.nrm[i * 3 + 2] > -0.01) out++; }
      assert.ok(out / tot > 0.97, `only ${out}/${tot} normals face outward (${mode})`);
    }
  });
  test(`${name}: the feet reach the ground and the head height matches the plumb-line pose`, () => {
    const g = whole(f); let lo = 1e9; for (let i = 0; i < g.pos.length / 3; i++) lo = Math.min(lo, g.pos[i * 3 + 1]);
    assert.ok(lo > -0.02 && lo < 0.06, `lowest vertex ${lo}`);
    const top = Math.max(...L.torsoRings(f, FIT, 0.0225, TY).map((r) => r.y)); assert.ok(top > 1.45 && top < 1.6, `neck top ${top}`);
  });
  test(`${name}: arms hang clear of the torso below the armpit (bind pose, above the hips: at rest the rig angles them out past the hips)`, () => {
    for (const d of [0.2, 0.3, 0.4]) { const arm = L.armRings(f, FIT, 1, 0.01, TY + SHY).find((r) => Math.abs(r.t - d) < 0.006)!, a = L.torsoAt(f, FIT, TY + SHY - d - TY); assert.ok(arm.cx - arm.rx > a.rx - 0.03, `arm at ${d} m overlaps the torso by ${(a.rx - (arm.cx - arm.rx)).toFixed(3)}`); }
  });
  test(`${name}: a skirt moves with the thighs, more the lower it hangs`, () => {
    const w = (y: number, x: number) => L.skirtW(y, x).filter(([b]) => b === L.BONE.thL || b === L.BONE.thR || b === L.BONE.shL || b === L.BONE.shR).reduce((a, [, v]) => a + v, 0);
    assert.ok(w(0.07, 0) < 0.01 && w(-0.2, 0.1) > 0.3 && w(-0.6, 0.1) > 0.7);
    assert.ok(L.skirtW(-0.2, 0.15).find(([b]) => b === L.BONE.thL)![1] > L.skirtW(-0.2, -0.15).find(([b]) => b === L.BONE.thL)![1]);
  });
}
