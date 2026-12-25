/**
 * The wardrobe on the new bodies.
 *
 * The wardrobe already says what every garment is in its own terms: a zone (torso, arm, leg), a height and an angle round it. So nothing is redrawn garment by
 * garment. The outfit is painted as flat pictures of the three zones, and the body's shader works out, for every pixel on screen, where on those pictures that
 * point of the body is (from where it sits on the standing body). Edges are therefore as sharp as the pictures at any distance, with nothing baked per person.
 */
import * as THREE from 'three';
import { paintCanvas, type PartSpec } from './dress.ts';
import type { Dressed, Op } from './wardrobe.ts';

/** what a point ends up as: nothing on it, the inner clothes, the outer layer, or footwear */
export const BARE = 0, INNER = 1, OUTER = 2, BOOT = 3;
const SPEC: Record<'torso' | 'arm' | 'leg', PartSpec> = {
  torso: { zone: 'torso', y0: -0.165, y1: 0.6, w: 512, h: 512, rad: 0.17 }, arm: { zone: 'arm', y0: 0, y1: 0.72, w: 192, h: 512, rad: 0.05 }, leg: { zone: 'leg', y0: 0, y1: 0.9, w: 256, h: 640, rad: 0.07 },
};
/** how much finer than their design size the pictures are painted, and where each sits on the one sheet */
const K = 1.5, GAP = 8;
const CELL = { torso: [0, 0], arm: [SPEC.torso.w * K + GAP, 0], leg: [(SPEC.torso.w + SPEC.arm.w) * K + 2 * GAP, 0] } as const;
const SHEET = [(SPEC.torso.w + SPEC.arm.w + SPEC.leg.w) * K + 2 * GAP, Math.max(SPEC.torso.h, SPEC.arm.h, SPEC.leg.h) * K] as const;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const DEG = 180 / Math.PI, STEP = 0.02;

export interface Joints { (name: string): THREE.Vector3 }
/** one body's landmarks for finding a point on the zones */
export interface Frame {
  arm: THREE.Vector3; elbowX: number; wrist: THREE.Vector3; neckY: number; pelvisY: number; crotch: number; thigh: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3;
  /** the trunk's half width, middle and half depth, every `STEP` metres of height from `y0` */
  oval: Float32Array; y0: number;
}

export function frameOfBody(pos: ArrayLike<number>, at: Joints): Frame {
  const arm = at('upperarm_l'), wrist = at('hand_l'), thigh = at('thigh_l'), neckY = at('neck_01').y, armX = Math.abs(arm.x), crotch = thigh.y - 0.085;
  // the trunk's width and depth at each height, so angles are measured round it as round an oval
  const rows = new Map<number, [number, number, number]>();
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]), y = pos[i + 1], z = pos[i + 2];
    if (x > armX - 0.01 || y < crotch - 0.05 || y > neckY + 0.09) continue;
    const k = Math.round(y / STEP), r = rows.get(k) ?? rows.set(k, [0.02, 9, -9]).get(k)!;
    r[0] = Math.max(r[0], x); r[1] = Math.min(r[1], z); r[2] = Math.max(r[2], z);
  }
  const keys = [...rows.keys()], lo = Math.min(...keys), hi = Math.max(...keys), oval = new Float32Array((hi - lo + 1) * 4);
  for (let k = lo; k <= hi; k++) {
    let w = 0, z0 = 0, z1 = 0, n = 0;
    for (let d = -3; d <= 3; d++) { const r = rows.get(k + d); if (r) { w += r[0]; z0 += r[1]; z1 += r[2]; n++; } }
    oval.set([w / n, (z0 + z1) / n / 2, Math.max(0.03, (z1 - z0) / n / 2), 0], (k - lo) * 4);
  }
  return { arm: arm.clone(), elbowX: Math.abs(at('lowerarm_l').x), wrist: wrist.clone(), neckY, pelvisY: at('pelvis').y, crotch, thigh: thigh.clone(), knee: at('calf_l').clone(), ankle: at('foot_l').clone(), oval, y0: lo * STEP };
}

/** straight lines through the points given, carried on at both ends */
const track = (x: number, ...pts: [number, number][]) => {
  let i = 0; while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
  const a = pts[i], b = pts[i + 1]; return a[1] + (b[1] - a[1]) * ((x - a[0]) / (b[0] - a[0]));
};
/** where on the zones a point of the standing body lies: [zone, picture column share, height]. The shader below does the same sum. */
export function zoneAt(f: Frame, x: number, y: number, z: number): [number, number, number] {
  const ax = Math.abs(x), s = x >= 0 ? 1 : -1, armX = Math.abs(f.arm.x), wristX = Math.abs(f.wrist.x), armY = f.arm.y;
  if (y > armY - 0.2 && ax > armX - 0.012 + Math.max(0, armY - y) * 0.55) { // an arm (it stands straight out, so |x| runs along it)
    const t = clamp((ax - armX) / (wristX - armX), 0, 1), cy = armY + (f.wrist.y - armY) * t, cz = f.arm.z + (f.wrist.z - f.arm.z) * t;
    return [1, 0.5 + Math.atan2(z - cz, y - cy) * DEG / 360, Math.max(0.001, track(ax, [armX, 0], [f.elbowX, 0.29], [wristX, 0.57], [wristX + 0.19, 0.74]))];
  }
  const thigh = f.thigh, knee = f.knee, ankle = f.ankle;
  if (y < f.crotch + Math.max(0, ax - 0.04) * 0.25 && ax < armX + 0.05) { // a leg
    const k = clamp((thigh.y - y) / (thigh.y - ankle.y), 0, 1), cx = Math.abs(thigh.x) + (Math.abs(ankle.x) - Math.abs(thigh.x)) * k;
    const cz = y > knee.y ? thigh.z + (knee.z - thigh.z) * clamp((thigh.y - y) / (thigh.y - knee.y), 0, 1) : knee.z + (ankle.z - knee.z) * clamp((knee.y - y) / (knee.y - ankle.y), 0, 1);
    return [2, 0.5 + Math.atan2(z - cz, s * x - cx) * DEG / 360, Math.max(0.001, track(thigh.y - y, [0, 0], [thigh.y - knee.y, 0.44], [thigh.y - ankle.y, 0.865]))];
  }
  const n = f.oval.length / 4, at = clamp((y - f.y0) / STEP, 0, n - 1.001), i = Math.floor(at), t = at - i;
  const o = (k: number) => f.oval[i * 4 + k] * (1 - t) + f.oval[(i + 1) * 4 + k] * t;
  /** heights: the wardrobe's (measured up from the hips) against this body's own landmarks */
  const height = (v: number) => track(v, [f.crotch, -0.14], [f.pelvisY, -0.02], [f.pelvisY + 0.09, 0.055], [armY - 0.085, 0.33], [armY, 0.455], [f.neckY, 0.535], [f.neckY + 0.032, 0.6]);
  let h = height(y);
  if (y > f.neckY - 0.09) h = height(y - (0.028 - 0.3 * Math.max(-0.02, z)) * clamp((y - (f.neckY - 0.09)) / 0.09, 0, 1)); // the neckline rides lower at the throat than at the nape
  return [0, 0.5 + Math.atan2(x / o(0), (z - o(1)) / o(2)) * DEG / 360, y > f.neckY + 0.09 ? 9 : h]; // (above the collar is all skin)
}

const GLSL = `
uniform sampler2D uCloth; uniform sampler2D uOval; uniform sampler2D uStub; uniform float uLoose; float foldH = 0.0;
uniform vec3 wArm; uniform vec3 wWrist; uniform vec3 wThigh; uniform vec3 wKnee; uniform vec3 wAnkle; uniform float wElbowX; uniform float wNeckY; uniform float wPelvisY; uniform float wCrotch; uniform float wY0;
varying vec3 vBind;
float seg( float x, float x0, float y0, float x1, float y1 ) { return y0 + ( y1 - y0 ) * ( x - x0 ) / ( x1 - x0 ); }
float heightAt( float v ) {
  float armY = wArm.y;
  if ( v < wPelvisY ) return seg( v, wCrotch, -0.14, wPelvisY, -0.02 );
  if ( v < wPelvisY + 0.09 ) return seg( v, wPelvisY, -0.02, wPelvisY + 0.09, 0.055 );
  if ( v < armY - 0.085 ) return seg( v, wPelvisY + 0.09, 0.055, armY - 0.085, 0.33 );
  if ( v < armY ) return seg( v, armY - 0.085, 0.33, armY, 0.455 );
  if ( v < wNeckY ) return seg( v, armY, 0.455, wNeckY, 0.535 );
  return seg( v, wNeckY, 0.535, wNeckY + 0.032, 0.6 );
}
float lumps( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float n = dot( i, vec3( 1.0, 57.0, 113.0 ) );
  #define H1( k ) fract( sin( n + k ) * 43758.5453 )
  return mix( mix( mix( H1( 0.0 ), H1( 1.0 ), f.x ), mix( H1( 57.0 ), H1( 58.0 ), f.x ), f.y ), mix( mix( H1( 113.0 ), H1( 114.0 ), f.x ), mix( H1( 170.0 ), H1( 171.0 ), f.x ), f.y ), f.z ) * 2.0 - 1.0;
}
float bell( float x, float mid, float wide ) { float d = ( x - mid ) / wide; return exp( - d * d ); }
// where cloth creases when it is worn: a height in metres (ridges up), by zone (0 trunk, 1 arm, 2 leg), angle round it and height along it
float creases( int zone, float a, float h, vec3 p ) {
  // a few uneven folds, broken up along their length: regular ripples read as corrugation, not cloth
  float w = lumps( p * 24.0 ), g = smoothstep( -0.25, 0.6, lumps( p * 17.0 + 7.3 ) ), v = 0.0;
  if ( zone == 1 ) {
    v += bell( h, 0.285, 0.045 ) * ( 0.35 + 0.65 * max( sin( a ), 0.0 ) ) * sin( h * 165.0 + sin( a ) * 2.2 + w * 3.6 ) * 0.0036;     // inside the elbow
    v += bell( h, 0.505, 0.024 ) * sin( h * 230.0 + a + w * 2.5 ) * 0.0018 * g;                                              // pushed up above the cuff
    v += bell( h, 0.07, 0.055 ) * max( - cos( a ), 0.0 ) * sin( h * 140.0 + sin( a * 2.0 ) * 2.0 + w * 2.5 ) * 0.003;            // under the arm
  } else if ( zone == 2 ) {
    v += bell( h, 0.08, 0.05 ) * max( sin( a ), 0.0 ) * sin( h * 140.0 + cos( a ) * 6.0 + w * 2.5 ) * 0.0026;                  // pulled across the lap
    v += bell( h, 0.45, 0.05 ) * ( 0.2 + 0.8 * max( - sin( a ), 0.0 ) ) * sin( h * 150.0 + sin( a * 2.0 ) * 2.0 + w * 3.6 ) * 0.0028 * g;   // the knee
    v += uLoose * smoothstep( 0.73, 0.82, h ) * sin( h * 135.0 + sin( a + w * 2.0 ) * 2.0 + w * 2.5 ) * 0.0042;               // stacked on the shoe
    v += uLoose * bell( sin( a ), 1.0, 0.012 ) * smoothstep( 0.1, 0.26, h ) * ( 1.0 - smoothstep( 0.68, 0.78, h ) ) * 0.0022;    // the leg's front crease
  } else {
    v += bell( h, 0.105, 0.04 ) * ( 0.35 + 0.65 * abs( sin( a ) ) ) * sin( h * 150.0 + sin( a * 2.0 ) * 2.5 + w * 3.6 ) * 0.0028 * g;   // gathered at the waist
    v += bell( h, 0.33, 0.06 ) * smoothstep( 0.6, 1.0, abs( sin( a ) ) ) * sin( ( h + abs( p.x ) * 0.8 ) * 130.0 + w * 2.5 ) * 0.003;   // drawn from the armpit
  }
  return v + lumps( p * 11.0 ) * 0.0022;                                                                                  // nothing hangs perfectly smooth
}
vec4 clothAt( vec3 p ) {
  float x = p.x, y = p.y, z = p.z, ax = abs( x ), s = x >= 0.0 ? 1.0 : -1.0, armX = abs( wArm.x ), wristX = abs( wWrist.x ), armY = wArm.y, u, h, y0, y1; vec4 cell; int zone = 0;
  if ( y > armY - 0.2 && ax > armX - 0.012 + max( 0.0, armY - y ) * 0.55 ) {
    float t = clamp( ( ax - armX ) / ( wristX - armX ), 0.0, 1.0 ), cy = armY + ( wWrist.y - armY ) * t, cz = wArm.z + ( wWrist.z - wArm.z ) * t;
    u = 0.5 + atan( z - cz, y - cy ) / 6.2831853;
    h = ax < wElbowX ? seg( ax, armX, 0.0, wElbowX, 0.29 ) : ax < wristX ? seg( ax, wElbowX, 0.29, wristX, 0.57 ) : seg( ax, wristX, 0.57, wristX + 0.19, 0.74 );
    h = max( 0.001, h ); cell = ARM_CELL; y0 = 0.0; y1 = 0.72; zone = 1;
  } else if ( y < wCrotch + max( 0.0, ax - 0.04 ) * 0.25 && ax < armX + 0.05 ) {
    float k = clamp( ( wThigh.y - y ) / ( wThigh.y - wAnkle.y ), 0.0, 1.0 ), cx = abs( wThigh.x ) + ( abs( wAnkle.x ) - abs( wThigh.x ) ) * k;
    float cz = y > wKnee.y ? wThigh.z + ( wKnee.z - wThigh.z ) * clamp( ( wThigh.y - y ) / ( wThigh.y - wKnee.y ), 0.0, 1.0 ) : wKnee.z + ( wAnkle.z - wKnee.z ) * clamp( ( wKnee.y - y ) / ( wKnee.y - wAnkle.y ), 0.0, 1.0 );
    u = 0.5 + atan( z - cz, s * x - cx ) / 6.2831853;
    float d = wThigh.y - y; h = max( 0.001, d < wThigh.y - wKnee.y ? seg( d, 0.0, 0.0, wThigh.y - wKnee.y, 0.44 ) : seg( d, wThigh.y - wKnee.y, 0.44, wThigh.y - wAnkle.y, 0.865 ) );
    cell = LEG_CELL; y0 = 0.0; y1 = 0.9; zone = 2;
  } else {
    float n = float( textureSize( uOval, 0 ).x ), at = clamp( ( y - wY0 ) / 0.02, 0.0, n - 1.001 ); int i = int( at );
    vec3 o = mix( texelFetch( uOval, ivec2( i, 0 ), 0 ).xyz, texelFetch( uOval, ivec2( i + 1, 0 ), 0 ).xyz, fract( at ) );
    u = 0.5 + atan( x / o.x, ( z - o.y ) / o.z ) / 6.2831853;
    h = heightAt( y );
    if ( y > wNeckY - 0.09 ) h = heightAt( y - ( 0.028 - 0.3 * max( -0.02, z ) ) * clamp( ( y - ( wNeckY - 0.09 ) ) / 0.09, 0.0, 1.0 ) );
    if ( y > wNeckY + 0.09 ) h = 9.0;
    cell = TORSO_CELL; y0 = -0.165; y1 = 0.6;
  }
  float row = 1.0 - ( h - y0 ) / ( y1 - y0 );
  if ( row < 0.0 || row >= 1.0 ) return vec4( 0.0 );
  vec2 at = vec2( cell.x + clamp( u, 0.002, 0.998 ) * cell.z, 1.0 - ( cell.y + row * cell.w ) );   // (the sheet is a canvas: its first row is the top)
  // the level of detail is set from how fast the body itself passes under the pixel, so the joins round the back leave no seam
  float foot = max( length( dFdx( p ) ), length( dFdy( p ) ) );
  vec4 c = textureLod( uCloth, at, clamp( log2( foot * 850.0 ), 0.0, 3.0 ) );
  foldH = c.a > 0.5 ? creases( zone, ( u - 0.5 ) * 6.2831853, h, p ) * ( 1.0 - smoothstep( 0.004, 0.011, foot ) ) : 0.0; // (too fine to draw from across a room)
  return c;
}
`;
const vec4 = (z: keyof typeof CELL) => `vec4( ${(CELL[z][0] / SHEET[0]).toFixed(6)}, ${(CELL[z][1] / SHEET[1]).toFixed(6)}, ${(SPEC[z].w * K / SHEET[0]).toFixed(6)}, ${(SPEC[z].h * K / SHEET[1]).toFixed(6)} )`;
const CODE = GLSL.replaceAll('TORSO_CELL', vec4('torso')).replaceAll('ARM_CELL', vec4('arm')).replaceAll('LEG_CELL', vec4('leg'));

export interface Extras {
  /** a shoe's colour and how far up the leg it comes, measured down from the hip */
  boot?: { col: string; from: number };
}

/** the operations an outfit puts on each zone, in the order they go on */
export function layersOf(d: Dressed): { inner: Op[]; outer: Op[] } {
  const belt: Op[] = d.belt ? [{ z: 'torso', k: 'band', y0: 0.015, y1: 0.065, col: d.belt.col }, { z: 'torso', k: 'band', y0: 0.02, y1: 0.06, col: '#c9ced8', az: 0, hw: 9 }, { z: 'torso', k: 'band', y0: 0.03, y1: 0.05, col: d.belt.col, az: 0, hw: 5 }] : [];
  const glove: Op[] = d.glove ? [{ z: 'arm', k: 'band', y0: 0.53, y1: 0.8, col: d.glove }] : [];
  const neck: Op[] = d.neck && d.neck !== '@skin' ? [{ z: 'torso', k: 'band', y0: 0.5, y1: 0.58, col: d.neck }] : [];
  return { inner: [...d.inner.torso, ...d.inner.arm, ...d.inner.leg, ...neck, ...belt, ...glove], outer: d.outer.on ? [...d.outer.torso, ...d.outer.arm] : [] };
}

export interface Outfit { texture: THREE.CanvasTexture; /** what covers each point of the standing body */ layerAt: (x: number, y: number, z: number) => number }

/** paint an outfit's sheet; where nothing is worn it is clear and the skin shows */
export function paintOutfit(frame: Frame, d: Dressed | null, extras: Extras = {}): Outfit {
  const sheet = document.createElement('canvas'); sheet.width = SHEET[0]; sheet.height = SHEET[1]; const c = sheet.getContext('2d', { willReadFrequently: true })!;
  const alpha: Partial<Record<keyof typeof CELL, Uint8ClampedArray>> = {};
  const b = extras.boot, rowOf = (s: PartSpec, h: number) => clamp(Math.round((1 - (h - s.y0) / (s.y1 - s.y0)) * s.h * K), 0, s.h * K);
  if (d) {
    const L = layersOf(d);
    for (const z of ['torso', 'arm', 'leg'] as const) {
      const s = SPEC[z], [x, y] = CELL[z], w = s.w * K, h = s.h * K;
      c.drawImage(paintCanvas(s, L.inner, '', false, K, 0.4), x, y);
      // an outer layer ends at its own hem and cuff
      const rows = z === 'torso' ? [0, rowOf(s, d.outer.hem)] : z === 'arm' ? [rowOf(s, d.outer.sleeve), h] : null;
      if (d.outer.on && rows && rows[1] > rows[0]) {
        const over = paintCanvas(s, L.outer, '', false, K, 0.4), o = over.getContext('2d')!.getImageData(0, 0, w, h).data, mask = new Uint8ClampedArray(w * h);
        for (let j = rows[0]; j < rows[1]; j++) for (let i = 0; i < w; i++) mask[j * w + i] = o[(j * w + i) * 4 + 3];
        alpha[z] = mask; c.drawImage(over, 0, rows[0], w, rows[1] - rows[0], x, y + rows[0], w, rows[1] - rows[0]);
      }
    }
  }
  if (b) { const [x, y] = CELL.leg; c.fillStyle = b.col; c.fillRect(x, y, SPEC.leg.w * K, rowOf(SPEC.leg, b.from)); }
  const data = c.getImageData(0, 0, SHEET[0], SHEET[1]).data;
  const texture = new THREE.CanvasTexture(sheet);
  texture.colorSpace = THREE.SRGBColorSpace; texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 4;
  const layerAt = (px: number, py: number, pz: number) => {
    const [zi, u, h] = zoneAt(frame, px, py, pz), z = (['torso', 'arm', 'leg'] as const)[zi], s = SPEC[z], row = Math.floor((1 - (h - s.y0) / (s.y1 - s.y0)) * s.h * K);
    if (row < 0 || row >= s.h * K) return BARE;
    if (b && z === 'leg' && h >= b.from) return BOOT;
    const col = clamp(Math.floor(u * s.w * K), 0, s.w * K - 1);
    if ((alpha[z]?.[row * s.w * K + col] ?? 0) > 127) return OUTER;
    return data[((CELL[z][1] + row) * SHEET[0] + CELL[z][0] + col) * 4 + 3] > 127 ? INNER : BARE;
  };
  return { texture, layerAt };
}

const clear = new THREE.DataTexture(new Uint8Array(4), 1, 1); clear.needsUpdate = true;
/**
 * The skin's material with an outfit laid over the skin picture. The body's geometry must carry `aBind`: each point's place on the body as modelled.
 * `stubble` is a picture in the skin's own layout, painted on under the clothes.
 */
/** `loose`: 1 for trousers that hang straight and stack on the shoe */
export function wearOn(m: THREE.MeshToonMaterial, frame: Frame, cloth: THREE.Texture, stubble: THREE.Texture | null, loose = 0) {
  const n = frame.oval.length / 4, oval = new THREE.DataTexture(frame.oval, n, 1, THREE.RGBAFormat, THREE.FloatType); oval.needsUpdate = true;
  const u = { uCloth: { value: cloth }, uOval: { value: oval }, uStub: { value: stubble ?? clear }, wArm: { value: frame.arm }, wWrist: { value: frame.wrist }, wThigh: { value: frame.thigh }, wKnee: { value: frame.knee }, wAnkle: { value: frame.ankle },
    wElbowX: { value: frame.elbowX }, uLoose: { value: loose }, wNeckY: { value: frame.neckY }, wPelvisY: { value: frame.pelvisY }, wCrotch: { value: frame.crotch }, wY0: { value: frame.y0 } };
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aBind; varying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = aBind;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CODE)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec4 st = texture2D( uStub, vMapUv ); if ( st.a > 0.01 ) diffuseColor.rgb = mix( diffuseColor.rgb, st.rgb / st.a, st.a );
        vec4 cl = clothAt( vBind ); float on = smoothstep( 0.4, 0.6, cl.a ); if ( on > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, cl.rgb / max( cl.a, 0.001 ) * ( 1.0 + clamp( foldH / 0.004, -1.0, 1.0 ) * 0.055 ), on ); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dx = dFdx( - vViewPosition ), dy = dFdy( - vViewPosition ), r1 = cross( dy, normal ), r2 = cross( normal, dx ); float det = dot( dx, r1 );
        vec3 slope = sign( det ) * ( dFdx( foldH ) * r1 + dFdy( foldH ) * r2 ); normal = normalize( abs( det ) * normal - slope * 0.9 ); }`);
  };
  m.customProgramCacheKey = () => 'toon-v4-worn2';
  return () => oval.dispose();
}
