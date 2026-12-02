import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * A distant stand-in for a car: the detailed model's static shapes baked into one mesh per material, with cheap shading.
 * A full car is dozens of meshes; this is a handful, so a 20-car grid stays light. Animated glow and flames are left out.
 */
export function buildProxy(group: THREE.Group) {
  const body = group.children[0] as THREE.Object3D;
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    if (m.blending === THREE.AdditiveBlending || (m as THREE.MeshBasicMaterial).map?.name === 'halo') return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    if (g.index) { const flat = g.toNonIndexed(); g.dispose(); (byMat.get(m) ?? byMat.set(m, []).get(m)!).push(flat); } else (byMat.get(m) ?? byMat.set(m, []).get(m)!).push(g);
  });
  const root = new THREE.Group(), mats: THREE.Material[] = [], geos: THREE.BufferGeometry[] = [];
  for (const [m, list] of byMat) {
    const src = m as THREE.MeshStandardMaterial, merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose()); if (!merged) continue;
    const cheap = src.transparent ? new THREE.MeshBasicMaterial({ color: '#0d2030' }) : new THREE.MeshLambertMaterial({ color: src.color, map: src.map ?? null, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(merged, cheap); mesh.frustumCulled = true; root.add(mesh); mats.push(cheap); geos.push(merged);
  }
  return { group: root, dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); } };
}
