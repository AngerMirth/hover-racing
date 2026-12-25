import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { INK, OUTLINE_PX } from './tokens.ts';

/**
 * The shared 3D look: stepped ("cel") lighting from a small gradient ramp, a hard-edged highlight and a thin cool rim, plus inked outlines.
 * All toon materials share ONE shader program (the highlight and rim are uniforms), so the 20-car field costs no extra programs.
 */
/**
 * Shadows beyond the moving shadow box. The key light's box follows the player (crisp, includes the cars); past its edge it fades out and the
 * shadows of the fixed scenery (grandstands, gantries, masts) come from `farShadow`, a depth map of the whole circuit baked once. The two
 * are blended over the last fifth of the box, so a stand's shadow on the track is there as far as the track can be seen, and never pops in.
 * Only materials made by `toon()` carry the FAR_SHADOW define; everything else keeps three's own behaviour.
 */
export const farShadow = { uFarMap: { value: null as THREE.Texture | null }, uFarMat: { value: new THREE.Matrix4() }, uFarOn: { value: 0 }, uFarTexel: { value: 1 / 4096 }, uFarBias: { value: 0.001 } };
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, cut = chunk.indexOf('getPointShadow');
  if (cut > 0 && !chunk.includes('shadowEdge')) {
    const far = `
#if defined( FAR_SHADOW ) && defined( USE_SHADOWMAP )
	uniform sampler2D uFarMap; uniform float uFarOn; uniform float uFarTexel; uniform float uFarBias;
	#if NUM_DIR_LIGHT_SHADOWS > 0
	varying vec4 vFarShadowCoord;
	float farShadowAmount() {
		if ( uFarOn < 0.5 ) return 1.0;
		vec3 c = vFarShadowCoord.xyz / vFarShadowCoord.w;
		if ( c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0 ) return 1.0;
		float lit = 0.0;
		for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) lit += step( c.z - uFarBias, dot( texture2D( uFarMap, c.xy + vec2( float( i ), float( j ) ) * uFarTexel ), vec4( 255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0 ) ) );
		return lit / 9.0;
	}
	#else
	float farShadowAmount() { return 1.0; }
	#endif
#endif
`;
    const tail = 'float shadowEdge = max( abs( shadowCoord.x - 0.5 ), abs( shadowCoord.y - 0.5 ) ) * 2.0;\n\t\t\t'
      + '#if defined( FAR_SHADOW )\n\t\t\tfloat nearShare = 1.0 - smoothstep( 0.8, 0.99, shadowEdge );\n\t\t\tfloat nearShadow = mix( 1.0, shadow, shadowIntensity );\n\t\t\tif ( nearShare > 0.999 ) return nearShadow;\n\t\t\treturn mix( mix( 1.0, farShadowAmount(), shadowIntensity ), nearShadow, nearShare );\n\t\t\t#else\n\t\t\tshadowIntensity *= 1.0 - smoothstep( 0.8, 0.99, shadowEdge );\n\t\t\treturn mix( 1.0, shadow, shadowIntensity );\n\t\t\t#endif';
    const head = chunk.slice(0, cut).split('return mix( 1.0, shadow, shadowIntensity );').join(tail.replace(/\\n/g, '\n').replace(/\\t/g, '\t'));
    THREE.ShaderChunk.shadowmap_pars_fragment = far + head + chunk.slice(cut);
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

/** People are shaded gently: one soft roll from lit to shade with no hard edge. Stepped bands across a face read as low-poly facets. */
let softRamp: THREE.DataTexture | null = null;
function soft() {
  if (softRamp) return softRamp;
  const n = 64, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * 2 - 1, t = Math.min(1, Math.max(0, (d + 0.35) / 1.0)), v = 0.64 + 0.34 * t * t * (3 - 2 * t);
    data.set([v * 255, v * 255, v * 255, 255], i * 4);
  }
  softRamp = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat); softRamp.minFilter = softRamp.magFilter = THREE.LinearFilter; softRamp.needsUpdate = true;
  return softRamp;
}

export interface ToonOptions extends THREE.MeshToonMaterialParameters {
  /** a person: soft shading, no hard rim */
  person?: boolean;
  /** strength of the hard highlight (0 = none; metal ~0.8, paint ~0.35) */
  spec?: number;
  /** highlight size: higher = smaller */
  size?: number;
  rim?: number;
  /** Scenery form-shading (buildings, trees, rocks): a cool darker shade side, a lighter roof, darkening toward the ground (or the underside of a canopy) and a small
   *  tone difference between copies. `base` is the geometry's lowest local y; `h` is the height in metres over which the ground darkening eases off. */
  scenery?: { base: number; h: number; lo: number; hi?: number };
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
/** Materials for buildings, floors and furniture: no rim light. The rim is a hard step on how edge-on a surface is to the camera, and on a big flat wall that edge-on line sweeps across it as the camera zooms. */
export const arch = (o: ToonOptions = {}) => toon({ rim: 0, ...o });
export function toon({ spec = 0.3, size = 0.955, rim = 0.22, scenery, person, ...p }: ToonOptions = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap: person ? soft() : gradient(), ...p });
  if (person) rim = 0;
  m.customProgramCacheKey = () => (scenery ? 'toon-v4-scn' : 'toon-v4'); m.defines = { ...m.defines, FAR_SHADOW: '', ...(scenery ? { SCENERY: '' } : {}) };
  m.onBeforeCompile = (s) => {
    for (const k of Object.keys(farShadow)) s.uniforms[k] = farShadow[k as keyof typeof farShadow];
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n#if defined( FAR_SHADOW ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nuniform mat4 uFarMat; varying vec4 vFarShadowCoord;\n#endif\n#ifdef SCENERY\nuniform float uBaseY; varying float vHt; varying float vSeed;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef SCENERY
      { float sy = length(modelMatrix[1].xyz); vec2 at = modelMatrix[3].xz;
        #ifdef USE_INSTANCING
        sy *= length(instanceMatrix[1].xyz); at += instanceMatrix[3].xz;
        #endif
        vHt = (position.y - uBaseY) * sy; vSeed = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453); }
      #endif`)
      .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n#if defined( FAR_SHADOW ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nvFarShadowCoord = uFarMat * shadowWorldPosition;\n#endif');
    if (scenery) { s.uniforms.uBaseY = { value: scenery.base }; s.uniforms.uAoH = { value: scenery.h }; s.uniforms.uAoLo = { value: scenery.lo }; s.uniforms.uAoHi = { value: scenery.hi ?? 1 }; }
    s.uniforms.uSpec = { value: spec }; s.uniforms.uSize = { value: size }; s.uniforms.uRim = { value: rim }; s.uniforms.uFade = fadeUniforms.uFade; s.uniforms.uFadeDir = fadeUniforms.uFadeDir;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSpec; uniform float uSize; uniform float uRim; uniform float uFade; uniform float uFadeDir;\n#ifdef SCENERY\nuniform float uAoH; uniform float uAoLo; uniform float uAoHi; varying float vHt; varying float vSeed;\n#endif')
      .replace('#include <opaque_fragment>', `{
        ${FADE_GLSL}
        #ifdef SCENERY
        {
          #if NUM_DIR_LIGHTS > 0
          float away = smoothstep(0.08, -0.25, dot(normal, directionalLights[0].direction));
          outgoingLight *= mix(vec3(1.04, 1.0, 0.94), vec3(0.58, 0.65, 0.86), away);
          #endif
          outgoingLight *= 1.0 + 0.09 * max(0.0, dot(normal, normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0))));
          outgoingLight *= mix(uAoLo, uAoHi, smoothstep(0.0, uAoH, vHt)) * (0.93 + 0.14 * vSeed);
        }
        #endif
        vec3 vd = normalize(vViewPosition);
        // The highlight and the rim are hard steps on the angle of view. On a rounded shape that draws a tidy shine; on a flat panel it draws a
        // straight edge that sweeps across the whole face as the view turns. So both fade out as a surface flattens (curvature = 1 / radius in metres).
        float bend = smoothstep(0.3, 0.9, length(fwidth(normal)) / max(length(fwidth(vViewPosition)), 1e-5));
        outgoingLight += vec3(0.62, 0.86, 1.0) * step(0.74, 1.0 - saturate(dot(normal, vd))) * uRim * bend;
        #if NUM_DIR_LIGHTS > 0
        vec3 hv = normalize(directionalLights[0].direction + vd);
        outgoingLight += directionalLights[0].color * step(uSize, dot(normal, hv)) * uSpec * 0.45 * bend;
        #endif
      }
      #include <opaque_fragment>`);
  };
  return m;
}

// ---- outlines: a back-face shell pushed outward by a constant number of screen pixels (reads as ink at any distance) ----
export const outlineUniforms = { uFade: fadeUniforms.uFade, uFadeDir: fadeUniforms.uFadeDir, uRes: { value: new THREE.Vector2(1280, 720) }, uPx: { value: OUTLINE_PX }, uInk: { value: new THREE.Color(INK) }, uThin: { value: 0 } };
export const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: outlineUniforms,
  vertexShader: `uniform vec2 uRes; uniform float uPx; uniform float uThin;
    void main() {
      vec4 p4 = vec4(position, 1.0); vec3 nn = normal;
      #ifdef USE_INSTANCING
      p4 = instanceMatrix * p4; nn = mat3(instanceMatrix) * nn;
      #endif
      vec4 clip = projectionMatrix * modelViewMatrix * p4;
      vec3 n = normalize(normalMatrix * nn);
      vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy; float l = length(dir); dir = l > 1e-4 ? dir / l : vec2(0.0);
      float w = uPx * clamp(26.0 / max(clip.w, 0.1), 0.55, 1.8);
      float ppm = projectionMatrix[1][1] * uRes.y * 0.5 / max(clip.w, 0.1);   // how many pixels a metre takes up here
      w = mix(w, uPx * clamp(ppm / 340.0, 0.1, 0.34), uThin);                          // in the buildings the ink thins as the view pulls back
      clip.xy += dir * (w * 2.0 / uRes) * clip.w;
      gl_Position = clip;
    }`,
  fragmentShader: `uniform vec3 uInk; uniform float uFade; uniform float uFadeDir; void main() { ${FADE_GLSL} gl_FragColor = vec4(uInk, 1.0); }`,
});
/** The ink for people: a very fine line round a figure seen close, fading to none when the figure is small (where any line swamps the face). */
const PERSON_INK = OUTLINE_PX * 0.3;
const personWidth = `float ppm = projectionMatrix[1][1] * uRes.y * 0.5 / max(clip.w, 0.1);
      float w = uPx * smoothstep(110.0, 520.0, ppm);`;
export const characterOutline = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...outlineUniforms, uPx: { value: PERSON_INK } },
  vertexShader: outlineMaterial.vertexShader.replace(/float w = uPx[\s\S]*?uThin\);[^\n]*\n/, personWidth + '\n'), fragmentShader: outlineMaterial.fragmentShader });
/** The same ink for a skinned body: the shell follows the bones, then is pushed out by the same number of screen pixels (shares the width uniform with characterOutline). */
export const characterSkinOutline = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: characterOutline.uniforms, fragmentShader: outlineMaterial.fragmentShader,
  vertexShader: `uniform vec2 uRes; uniform float uPx;
    #include <common>
    #include <skinning_pars_vertex>
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      vec3 n = normalize(normalMatrix * objectNormal);
      vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy; float l = length(dir); dir = l > 1e-4 ? dir / l : vec2(0.0);
      float ppm = projectionMatrix[1][1] * uRes.y * 0.5 / max(clip.w, 0.1);
      float w = uPx * smoothstep(110.0, 520.0, ppm);
      clip.xy += dir * (w * 2.0 / uRes) * clip.w;
      gl_Position = clip;
    }`,
});
/**
 * The ink for clothes on a skinned body. Cloth folds in on itself, and an ordinary ink shell pokes through the folds as little black
 * dashes; this one is set back in depth, so it shows round the edges and against whatever is well behind, and not in a crease.
 */
export const characterClothOutline = new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: characterOutline.uniforms, fragmentShader: outlineMaterial.fragmentShader,
  vertexShader: characterSkinOutline.vertexShader.replace('gl_Position = clip;', `vec4 behind = projectionMatrix * (modelViewMatrix * vec4(transformed, 1.0) - vec4(0.0, 0.0, 0.016, 0.0));
      clip.z = behind.z / behind.w * clip.w;
      gl_Position = clip;`),
});
/** a skinned ink hull for a skinned geometry: smooth normals by position (so seams do not open), bone weights kept */
export function skinnedHull(g: THREE.BufferGeometry, skinned: THREE.SkinnedMesh) {
  const n = g.index ? g.toNonIndexed() : g.clone(); n.deleteAttribute('uv'); n.deleteAttribute('normal');
  const smooth = toCreasedNormals(n, Math.PI); if (smooth !== n) n.dispose();
  const hull = new THREE.SkinnedMesh(smooth, characterSkinOutline); hull.userData.outline = true; hull.renderOrder = -1; hull.frustumCulled = false; hull.bind(skinned.skeleton, skinned.bindMatrix);
  return hull;
}
/** Tell the outline shader the drawing-buffer size so its width stays constant in real pixels. Call after every renderer.setSize / setPixelRatio. */
export function syncOutline(renderer: THREE.WebGLRenderer) {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()); outlineUniforms.uRes.value.copy(v);
  outlineUniforms.uPx.value = OUTLINE_PX * renderer.getPixelRatio(); characterOutline.uniforms.uPx.value = PERSON_INK * renderer.getPixelRatio();
}

/** One smoothed-normal hull for a whole set of meshes already expressed in a common space (so a box does not split into pieces at its corners). */
export function outlineHull(geos: THREE.BufferGeometry[], ink: THREE.Material = outlineMaterial) {
  const flat = geos.map((g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); return n; });
  const merged = mergeGeometries(flat, false); flat.forEach((g) => g.dispose());
  if (!merged) return null;
  const smooth = toCreasedNormals(merged, Math.PI); merged.dispose();
  const hull = new THREE.Mesh(smooth, ink); hull.userData.outline = true; hull.frustumCulled = true; hull.renderOrder = -1;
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
    const pm = new THREE.Mesh(merged, cheap); pm.castShadow = !src.transparent; pm.receiveShadow = true; group.add(pm); mats.push(cheap); geos.push(merged); // the stand-in casts the same shadow, so a car's shadow never changes when the model does
  }
  const hull = inked.length ? outlineHull(inked) : null; inked.forEach((g) => g.dispose());
  if (hull) { group.add(hull); geos.push(hull.geometry); }
  return { group, setOutline(on: boolean) { if (hull) hull.visible = on; }, dispose() { geos.forEach((g) => g.dispose()); mats.forEach((x) => x.dispose()); } };
}
