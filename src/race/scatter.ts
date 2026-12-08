import * as THREE from 'three';
import { outlineHull, outlineMaterial } from '../art/toon.ts';

export type Spot = { x: number; y: number; z: number; ry?: number; sx?: number; sy?: number; sz?: number; c?: string };

/** Instanced copies of one shape, optionally with a shared-matrix inked hull (the outline shader understands instancing) and per-instance colour. */
export function makeScatter(scene: THREE.Scene) {
  const dummy = new THREE.Object3D(), tmp = new THREE.Color();
  return (g: THREE.BufferGeometry, m: THREE.Material, list: Spot[], ink = false, shadow = false) => {
    if (!list.length) return undefined as unknown as THREE.InstancedMesh;
    const o = new THREE.InstancedMesh(g, m, list.length), hullGeo = ink ? outlineHull([g]) : null, h = hullGeo ? new THREE.InstancedMesh(hullGeo.geometry, outlineMaterial, list.length) : null;
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.ry ?? 0, 0); dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); h?.setMatrixAt(i, dummy.matrix);
      if (p.c) o.setColorAt(i, tmp.set(p.c));
    });
    o.castShadow = shadow; o.receiveShadow = true; scene.add(o); if (h) { h.renderOrder = -1; scene.add(h); }
    return o;
  };
}
