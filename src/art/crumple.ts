import * as THREE from 'three';

/**
 * Folds up the front of a car after a head-on hit, by moving the vertices of its meshes: the nose section concertinas and buckles,
 * the tip stays a point (it goes on into whatever was hit), and the rest of the shell takes smaller dents.
 * `body` is the car's own frame (+z forward). The movement is a pure function of position, so seams and ink lines stay together.
 */
export function crumple(body: THREE.Object3D, nose: number) {
  body.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), to = new THREE.Matrix4(), back = new THREE.Matrix4(), v = new THREE.Vector3();
  const noise = (x: number, y: number, z: number, k: number) => Math.sin(x * 7.3 * k + y * 11.9 + z * 5.1 * k + k) * Math.sin(x * 4.1 - y * 6.7 * k + z * 9.7 + 2 * k);
  const FROM = 0.75;
  const bend = (p: THREE.Vector3) => {
    const { x, y, z } = p;
    if (z > FROM) {
      const u = Math.min(1.3, (z - FROM) / (nose - FROM)), fold = Math.sin(u * Math.PI * 3.2), mid = Math.max(0, 1 - Math.abs(u - 0.55) * 1.6);
      p.z = FROM + (z - FROM) * 0.7 + 0.09 * Math.sin(u * Math.PI * 6) * mid + 0.07 * noise(x, y, z, 1) * mid;
      p.y = y + 0.17 * fold * mid + 0.09 * noise(x, y, z, 2) * mid + 0.06 * u;
      p.x = x * (1 + 0.45 * mid * Math.abs(fold)) + 0.08 * noise(x, y, z, 3) * mid + 0.07 * Math.sin(u * 5) * mid;
    } else { // dents and twisted panels over the rest of it
      p.x = x + 0.045 * noise(x, y, z, 4); p.y = y + 0.04 * noise(x, y, z, 5) - (z < -1.4 ? (-1.4 - z) * 0.05 * Math.sign(x || 1) : 0); p.z = z + 0.03 * noise(x, y, z, 6);
    }
  };
  const done = new Set<THREE.BufferGeometry>();
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || done.has(o.geometry)) return;
    to.multiplyMatrices(inv, o.matrixWorld); back.copy(to).invert();
    const ink = !!o.userData.outline;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g = split(g, 0.3, to);
    const pos = g.getAttribute('position') as THREE.BufferAttribute, moved = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(to); const x = v.x, y = v.y, z = v.z; bend(v); moved[i] = Math.hypot(v.x - x, v.y - y, v.z - z); v.applyMatrix4(back); pos.setXYZ(i, v.x, v.y, v.z);
    }
    if (!ink && g.getAttribute('normal')) { // creased where it has been folded, as smooth as before where it has not
      const old = (g.getAttribute('normal') as THREE.BufferAttribute).clone(); g.computeVertexNormals();
      const now = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) if (moved[i] < 0.07) now.setXYZ(i, old.getX(i), old.getY(i), old.getZ(i));
    }
    g.computeBoundingSphere(); o.geometry.dispose(); o.geometry = g; done.add(g);
  });
}

/** cut long triangles up (in the car's frame) so a flat panel has something to buckle with */
function split(g: THREE.BufferGeometry, max: number, to: THREE.Matrix4) {
  const names = Object.keys(g.attributes), src = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute), out: number[][] = names.map(() => []);
  const p = g.getAttribute('position') as THREE.BufferAttribute, a = new THREE.Vector3(), b = new THREE.Vector3();
  type Vert = number[][]; // one list of numbers per attribute
  const vert = (i: number): Vert => src.map((s) => Array.from({ length: s.itemSize }, (_, k) => s.getComponent(i, k)));
  const mid = (s: Vert, t: Vert): Vert => s.map((q, i) => q.map((n, k) => (n + t[i][k]) / 2));
  const pi = names.indexOf('position');
  const len = (s: Vert, t: Vert) => a.fromArray(s[pi]).applyMatrix4(to).distanceTo(b.fromArray(t[pi]).applyMatrix4(to));
  const tri = (x: Vert, y: Vert, z: Vert, depth: number) => {
    const l = [len(x, y), len(y, z), len(z, x)], m = Math.max(...l);
    if (m <= max || depth > 5) { for (const c of [x, y, z]) c.forEach((q, i) => out[i].push(...q)); return; }
    // always halve the longest edge: neighbouring triangles halve the same edge at the same point, so no cracks open
    if (m === l[0]) { const n = mid(x, y); tri(x, n, z, depth + 1); tri(n, y, z, depth + 1); }
    else if (m === l[1]) { const n = mid(y, z); tri(y, n, x, depth + 1); tri(n, z, x, depth + 1); }
    else { const n = mid(z, x); tri(z, n, y, depth + 1); tri(n, x, y, depth + 1); }
  };
  for (let i = 0; i + 2 < p.count; i += 3) tri(vert(i), vert(i + 1), vert(i + 2), 0);
  const r = new THREE.BufferGeometry();
  names.forEach((n, i) => r.setAttribute(n, new THREE.Float32BufferAttribute(out[i], src[i].itemSize)));
  g.dispose(); return r;
}
