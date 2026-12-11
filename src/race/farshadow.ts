import * as THREE from 'three';
import { farShadow } from '../art/toon.ts';
import type { Track } from './track.ts';

const SIZE = 4096;

/**
 * Bakes the shadows of everything fixed in the venue (anything that casts a shadow in the scene when this is called, so call it before any car
 * is added) into one depth map covering the whole circuit, seen from the sun. Toon materials read it past the edge of the moving shadow box, so
 * a grandstand's shadow on the track is there for as long as that part of the track can be seen. Costs one render now and nothing per frame.
 */
export function bakeFarShadow(renderer: THREE.WebGLRenderer, scene: THREE.Scene, track: Track, sun: THREE.Vector3) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of track.samples) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  const m = 260, lo = new THREE.Vector3(x0 - m, -25, z0 - m), hi = new THREE.Vector3(x1 + m, 170, z1 + m), mid = lo.clone().add(hi).multiplyScalar(0.5), R = lo.distanceTo(hi) / 2 + 10;
  const L = sun.clone().normalize(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  cam.position.copy(mid).addScaledVector(L, R); cam.lookAt(mid); cam.updateMatrixWorld(true);
  let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity, nz = -Infinity, fz = Infinity;
  for (let i = 0; i < 8; i++) {
    const v = new THREE.Vector3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z).applyMatrix4(cam.matrixWorldInverse);
    l = Math.min(l, v.x); r = Math.max(r, v.x); b = Math.min(b, v.y); t = Math.max(t, v.y); nz = Math.max(nz, v.z); fz = Math.min(fz, v.z);
  }
  Object.assign(cam, { left: l, right: r, bottom: b, top: t, near: Math.max(0.1, -nz - 5), far: -fz + 5 }); cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => { const g = o as THREE.Mesh; if ((g.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) && !o.castShadow && o.visible) { o.visible = false; hidden.push(o); } });
  const prevOverride = scene.overrideMaterial, prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha(), prevTarget = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate;
  scene.overrideMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevColor, prevAlpha); renderer.shadowMap.autoUpdate = prevShadow;
  (scene.overrideMaterial as THREE.Material).dispose(); scene.overrideMaterial = prevOverride; for (const o of hidden) o.visible = true;

  const mat = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  farShadow.uFarMat.value.copy(mat); farShadow.uFarMap.value = rt.texture; farShadow.uFarTexel.value = 1 / SIZE; farShadow.uFarBias.value = 0.9 / (cam.far - cam.near); farShadow.uFarOn.value = 1;
  return { dispose() { farShadow.uFarOn.value = 0; farShadow.uFarMap.value = null; rt.dispose(); } };
}
