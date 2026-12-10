import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, OUTLINE_PX } from './tokens.ts';

/**
 * The shared 3D look: stepped ("cel") lighting from a small gradient ramp, a hard-edged highlight and a thin cool rim, plus inked outlines.
 * All toon materials share ONE shader program (the highlight and rim are uniforms), so the 20-car field costs no extra programs.
 */
/**
 * Shadows end softly: the key light's shadow box follows the player, so without this a shadow is sliced off (and pops) at the box edge.
 * Fade the shadow out over the outer part of the box instead.
 */
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, cut = chunk.indexOf('getPointShadow');
  if (cut > 0 && !chunk.includes('shadowEdge')) {
    const head = chunk.slice(0, cut).split('return mix( 1.0, shadow, shadowIntensity );').join('float shadowEdge = max( abs( shadowCoord.x - 0.5 ), abs( shadowCoord.y - 0.5 ) ) * 2.0;\n\t\t\tshadowIntensity *= 1.0 - smoothstep( 0.55, 0.98, shadowEdge );\n\t\t\treturn mix( 1.0, shadow, shadowIntensity );');
    THREE.ShaderChunk.shadowmap_pars_fragment = head + chunk.slice(cut);
  }
}

let ramp: THREE.DataTexture | null = null;
function gradient() {
  if (ramp) return ramp;
  const n = 32, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * 2 - 1, v = d < 0.0 ? 0.5 : d < 0.45 ? 0.78 : 1.0; // shade / mid / lit
    data.set([v * 255, v * 255, v * 255, 255], i * 4);
  }
  ramp = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions extends THREE.MeshToonMaterialParameters {
  /** strength of the hard highlight (0 = none; metal ~0.8, paint ~0.35) */
  spec?: number;
  /** highlight size: higher = smaller */
  size?: number;
  rim?: number;
}

/**
 * Distance fade for the car's detail swap: a screen-door dither, so the full model and its distant stand-in cross-fade instead of popping.
 * `uFade` is the visibility of whatever is being drawn (1 = solid, no cost) and `uFadeDir` flips the dither pattern so the two models are exact complements.
 * One shared pair of uniforms, set per object by `attachFade` just before it draws.
 */
export const fadeUniforms = { uFade: { value: 1 }, uFadeDir: { value: 1 } };
const FADE_GLSL = 'if (uFade < 0.999) { float th = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (uFadeDir < 0.0) th = 1.0 - th; if (uFade <= th) discard; }';
export interface FadeState { v: number; dir: number }
/** Makes every mesh under `root` draw with the fade in `state` (and nothing else in the scene is affected). */
export function attachFade(root: THREE.Object3D, state: FadeState) {
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.onBeforeRender = () => { fadeUniforms.uFade.value = state.v; fadeUniforms.uFadeDir.value = state.dir; (m.material as unknown as { uniformsNeedUpdate: boolean }).uniformsNeedUpdate = true; };
    m.onAfterRender = () => { fadeUniforms.uFade.value = 1; };
  });
}
export function toon({ spec = 0.3, size = 0.955, rim = 0.22, ...p }: ToonOptions = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: gradient(), ...p });
  m.customProgramCacheKey = () => 'toon-v2';
  m.onBeforeCompile = (s) => {
    s.uniforms.uSpec = { value: spec }; s.uniforms.uSize = { value: size }; s.uniforms.uRim = { value: rim }; s.uniforms.uFade = fadeUniforms.uFade; s.uniforms.uFadeDir = fadeUniforms.uFadeDir;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSpec; uniform float uSize; uniform float uRim; uniform float uFade; uniform float uFadeDir;')
      .replace('#include <opaque_fragment>', `{
        ${FADE_GLSL}
        vec3 vd = normalize(vViewPosition);
        outgoingLight += vec3(0.62, 0.86, 1.0) * step(0.74, 1.0 - saturate(dot(normal, vd))) * uRim;
        #if NUM_DIR_LIGHTS > 0
        vec3 hv = normalize(directionalLights[0].direction + vd);
        outgoingLight += directionalLights[0].color * step(uSize, dot(normal, hv)) * uSpec * 0.45;
        #endif
      }
      #include <opaque_fragment>`);
  };
  return m;
}

// ---- outlines: a back-face shell pushed outward by a constant number of screen pixels (reads as ink at any distance) ----
export const outlineUniforms = { uFade: fadeUniforms.uFade, uFadeDir: fadeUniforms.uFadeDir, uRes: { value: new THREE.Vector2(1280, 720) }, uPx: { value: OUTLINE_PX }, uInk: { value: new THREE.Color(INK) } };
export const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: outlineUniforms,
  vertexShader: `uniform vec2 uRes; uniform float uPx;
    void main() {
      vec4 p4 = vec4(position, 1.0); vec3 nn = normal;
      #ifdef USE_INSTANCING
      p4 = instanceMatrix * p4; nn = mat3(instanceMatrix) * nn;
      #endif
      vec4 clip = projectionMatrix * modelViewMatrix * p4;
      vec3 n = normalize(normalMatrix * nn);
      vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy; float l = length(dir); dir = l > 1e-4 ? dir / l : vec2(0.0);
      float w = uPx * clamp(26.0 / max(clip.w, 0.1), 0.55, 1.8);
      clip.xy += dir * (w * 2.0 / uRes) * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: `uniform vec3 uInk; uniform float uFade; uniform float uFadeDir; void main() { ${FADE_GLSL} gl_FragColor = vec4(uInk, 1.0); }`,
});
/** Tell the outline shader the drawing-buffer size so its width stays constant in real pixels. Call after every renderer.setSize / setPixelRatio. */
export function syncOutline(renderer: THREE.WebGLRenderer) {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()); outlineUniforms.uRes.value.copy(v);
  outlineUniforms.uPx.value = OUTLINE_PX * renderer.getPixelRatio();
}

/** One smoothed-normal hull for a whole set of meshes already expressed in a common space (so a box does not split into pieces at its corners). */
export function outlineHull(geos: THREE.BufferGeometry[]) {
  const flat = geos.map((g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); return n; });
  const merged = mergeGeometries(flat, false); flat.forEach((g) => g.dispose());
  if (!merged) return null;
  const smooth = toCreasedNormals(merged, Math.PI); merged.dispose();
  const hull = new THREE.Mesh(smooth, outlineMaterial); hull.userData.outline = true; hull.frustumCulled = true; hull.renderOrder = -1;
  return hull;
}

/**
 * Bake every static mesh under `root` into one mesh per material (the animated parts are left alone), and optionally one inked hull.
 * A detailed car goes from ~140 draw calls to ~35 and the outline costs one more.
 */
export function bake(root: THREE.Object3D, skip: Set<THREE.Object3D>, { outline = true } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map<THREE.Material, THREE.BufferGeometry[]>(), hulls: THREE.BufferGeometry[] = [], old: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D) => {
    if (skip.has(o)) return;
    if (o instanceof THREE.Mesh) {
      old.push(o);
      const m = o.material as THREE.Material, g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      const flat = g.index ? g.toNonIndexed() : g; if (flat !== g) g.dispose();
      (by.get(m) ?? by.set(m, []).get(m)!).push(flat);
      o.geometry.computeBoundingSphere();
      if (outline && !o.userData.noOutline && !(m as THREE.Material).transparent && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial && (o.geometry.boundingSphere?.radius ?? 0) > 0.2) hulls.push(flat);
    }
    for (const c of [...o.children]) visit(c);
  };
  visit(root);
  const outlineSrc = hulls.map((g) => g.clone());
  for (const o of old) { o.parent?.remove(o); o.geometry.dispose(); }
  for (const [m, list] of by) {
    const merged = mergeGeometries(list, false); list.forEach((g) => g.dispose()); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m); mesh.castShadow = !(m as THREE.Material).transparent; mesh.receiveShadow = true; if ((m as THREE.Material).transparent) mesh.renderOrder = 2; root.add(mesh);
  }
  const hull = outline && outlineSrc.length ? outlineHull(outlineSrc) : null;
  outlineSrc.forEach((g) => g.dispose());
  if (hull) root.add(hull);
  return hull;
}

/**
 * A genuinely cheaper distant stand-in, built from the same parts BEFORE they are baked: small details (rings, blades, bolts, hoses) are left out,
 * everything else merges into one mesh per material. At 60 m+ the car is a few dozen pixels, so nothing visible is lost; triangles drop by about 80%.
 */
export function lowDetail(root: THREE.Object3D, minRadius = 0.3) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.Material;
    if (m.blending === THREE.AdditiveBlending) return;
    o.geometry.computeBoundingSphere(); if ((o.geometry.boundingSphere?.radius ?? 0) < minRadius) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
    const flat = g.index ? g.toNonIndexed() : g; if (flat !== g) g.dispose();
    (by.get(m) ?? by.set(m, []).get(m)!).push(flat);
  });
  const group = new THREE.Group(), mats: THREE.Material[] = [], geos: THREE.BufferGeometry[] = [], inked: THREE.BufferGeometry[] = [];
  for (const [m, list] of by) {
    if (!(m as THREE.Material).transparent && !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial) for (const g of list) { g.computeBoundingSphere(); if ((g.boundingSphere?.radius ?? 0) > 0.45) inked.push(g.clone()); }
    const src = m as THREE.MeshToonMaterial, merged = mergeGeometries(list, false); list.forEach((g) => g.dispose()); if (!merged) continue;
    const cheap = src.transparent ? new THREE.MeshBasicMaterial({ color: '#16385a' })
      : (src as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial ? new THREE.MeshBasicMaterial({ color: src.color, toneMapped: false })
      : toon({ color: src.color, map: src.map ?? null, side: THREE.DoubleSide, spec: 0.15, rim: 0.1 });
    group.add(new THREE.Mesh(merged, cheap)); mats.push(cheap); geos.push(merged);
  }
  const hull = inked.length ? outlineHull(inked) : null; inked.forEach((g) => g.dispose());
  if (hull) { group.add(hull); geos.push(hull.geometry); }
  return { group, setOutline(on: boolean) { if (hull) hull.visible = on; }, dispose() { geos.forEach((g) => g.dispose()); mats.forEach((x) => x.dispose()); } };
}
