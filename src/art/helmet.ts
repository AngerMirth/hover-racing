/**
 * The racing helmet that goes with each suit: a shell shaped round the head it is for, a tinted visor the face shows through, and the suit's own colours.
 * Built round the origin (at eye height, over the middle of the skull), so it can be put on a head or carried under an arm.
 */
import * as THREE from 'three';
import { toon, characterOutline } from './toon.ts';
import { cut, type Surf, suitColours } from './racesuit.ts';
import type { Pal } from './wardrobe.ts';

export type HelmetState = 'arm' | 'on' | 'away';
export const HELMET_STATES: { id: HelmetState; name: string }[] = [{ id: 'arm', name: 'Carried' }, { id: 'on', name: 'Worn' }, { id: 'away', name: 'Off' }];
export interface Skull { c: THREE.Vector3; r: THREE.Vector3 }

/**
 * How a helmet is carried: on its side under the right arm, the rim against the top of the hip and the crown out in the crook of the elbow, visor forward.
 * These are for the body's left (+x); `k` = -1 mirrors them to the right.
 */
const CROWN = new THREE.Vector3(0.56, 0.83, 0).normalize();
export function carryAt(shoulderX: number, pelvisY: number, k = 1) { return new THREE.Vector3(k * (shoulderX * 0.58 + 0.085), pelvisY + 0.218, -0.005); }
export function carryTurn(k = 1) {
  const up = new THREE.Vector3(k * CROWN.x, CROWN.y, CROWN.z), front = new THREE.Vector3(0, 0.1, 1);
  front.addScaledVector(up, -front.dot(up)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, front), up, front));
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bell = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
const EYE_Y = 0.006, WIDE = 1.1, TALL = 0.043; // the visor: its middle, half its sweep (radians) and half its height

function shape(skull: Skull) {
  const rx = skull.r.x + 0.028, rz = skull.r.z + 0.03, top = skull.r.y + 0.028;
  const low = (a: number) => -(0.108 + 0.03 * Math.max(0, Math.cos(a)) ** 1.5 - 0.012 * Math.max(0, -Math.cos(a)));
  const at = (a: number, y: number, out = 0) => {
    const c = Math.cos(a), sn = Math.sin(a), e = 1 / Math.hypot(sn / rx, c / rz);
    const f = y >= 0 ? Math.max(0, 1 - (y / top) ** 2) ** 0.46 : 1 - 0.2 * Math.min(1, y / low(a)) ** 2.6;
    const chin = 0.016 * Math.max(0, c) ** 3 * bell(y, -0.082, 0.045), lip = 0.012 * Math.max(0, -c) ** 6 * bell(y, 0.0, 0.022), r = (e + chin + lip) * f + out;
    return V(sn * r, y, c * r);
  };
  return { at, low, top };
}
const rimAt = (t: number) => ({ a: WIDE * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / 3.4), y: EYE_Y + TALL * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / 3.4) });
/** negative inside the visor's opening */
const opening = (a: number, y: number) => Math.abs(a / WIDE) ** 3.4 + Math.abs((y - EYE_Y) / TALL) ** 3.4 - 1;

const GLSL = `
uniform vec3 uBase; uniform vec3 uAcc; uniform vec3 uTrim; uniform float uTop; varying vec3 vH; varying vec3 vO;
float over( float d ) { float w = max( fwidth( d ) * 0.7, 1e-5 ); return smoothstep( -w, w, d ); }
vec3 paint() {
  float a = vH.x, y = vH.y, x = vO.x, z = vO.z, back = z < 0.0 ? 1.0 : 0.0;
  vec3 c = uAcc;
  // a band of the suit's dark cloth colour round the bottom, rising to the back
  float line = -0.052 + 0.052 * smoothstep( 0.9, 3.0, abs( a ) );
  c = mix( c, uBase, over( line - y ) ); c = mix( c, uTrim, over( 0.0028 - abs( y - line - 0.003 ) ) );
  // the stripe over the crown, front to back
  float s = abs( x ) - 0.022 - 0.006 * back;
  c = mix( c, uBase, over( -s ) * over( y - 0.052 ) ); c = mix( c, uTrim, over( 0.0032 - abs( s ) ) * over( y - 0.052 ) );
  c = mix( c, uTrim, over( 0.0036 - abs( x ) ) * over( y - 0.052 ) );
  // the team's mark over each ear
  vec2 m = vec2( ( abs( a ) - 1.75 ) * 0.11, y - 0.012 ) / 0.024;
  float p = 0.17 - abs( m.y - ( 0.55 - abs( m.x ) * 0.75 ) ), q = 0.17 - abs( m.y - ( -0.05 - abs( m.x ) * 0.75 ) );
  c = mix( c, uTrim, over( min( max( p, q ), 1.0 - abs( m.x ) ) ) );
  // air vents on the chin and at the back
  float vent = min( 0.0042 - abs( y + 0.094 ), 0.26 - abs( abs( a ) - 0.17 ) ); c = mix( c, vec3( 0.015 ), over( vent ) );
  float vent2 = min( 0.004 - abs( y - 0.03 ), 0.16 - abs( abs( abs( a ) - 3.14159 ) - 0.32 ) ); c = mix( c, vec3( 0.015 ), over( vent2 ) );
  return c;
}
`;

export function buildHelmet(pal: Pal, skull: Skull): THREE.Group {
  const { at, low, top } = shape(skull), col = suitColours(pal), group = new THREE.Group(); group.name = 'helmet';
  const NA = 72, NY = 40, s: Surf = { P: [], X: [], N: [], S: [], T: [] };
  for (let i = 0; i <= NA; i++) {
    const a = -Math.PI + (i / NA) * Math.PI * 2;
    for (let j = 0; j <= NY; j++) {
      const y = low(a) + (top - low(a)) * Math.sin(((j / NY) * Math.PI) / 2) ** 0.92, p = at(a, y); // (rows crowd towards the crown, where it curves most)
      const du = at(a + 0.01, y).sub(at(a - 0.01, y)), dv = at(a, Math.min(top, y + 0.001)).sub(at(a, y - 0.001)), n = j === NY ? V(0, 1, 0) : du.cross(dv).normalize();
      s.P.push(V(a, y, 0)); s.X.push(p); s.N.push(n); s.S.push([]);
    }
  }
  for (let i = 0; i < NA; i++) for (let j = 0; j < NY; j++) { const a = i * (NY + 1) + j, b = a + NY + 1; s.T.push(a, b, a + 1, a + 1, b, b + 1); }
  const geometry = (q: Surf, lift = 0) => {
    const g = new THREE.BufferGeometry(), map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], par: number[] = [], ix: number[] = [];
    for (const i of q.T) { let v = map.get(i); if (v === undefined) { map.set(i, (v = map.size)); const x = q.X[i].clone().addScaledVector(q.N[i], lift); pos.push(x.x, x.y, x.z); nor.push(q.N[i].x, q.N[i].y, q.N[i].z); par.push(q.P[i].x, q.P[i].y, 0); } ix.push(v); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPar', new THREE.Float32BufferAttribute(par, 3)); g.setIndex(ix); return g;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; group.add(o); return o; };

  const shell = geometry(cut(s, (i) => opening(s.P[i].x, s.P[i].y)));
  const paint = toon({ color: '#ffffff', spec: 0.18, person: true });
  const c = (hex: string) => ({ value: new THREE.Color(hex) }), u = { uBase: c(col.base), uAcc: c(col.accent), uTrim: c(col.trim), uTop: { value: top } };
  const before = paint.onBeforeCompile;
  paint.onBeforeCompile = (sh, r) => {
    before.call(paint, sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPar; varying vec3 vH; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aPar; vO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = paint();');
  };
  paint.customProgramCacheKey = () => 'toon-v4-helmet';
  mesh(shell, paint);
  const hull = new THREE.Mesh(shell, characterOutline); hull.userData.outline = true; group.add(hull);
  mesh(shell, toon({ color: '#101117', person: true, side: THREE.BackSide })).castShadow = false; // the lining

  const visor = mesh(geometry(cut(s, (i) => -opening(s.P[i].x, s.P[i].y)), -0.003), toon({ color: '#2b4a78', spec: 0.5, person: true, transparent: true, opacity: 0.3, depthWrite: false }));
  visor.castShadow = false; visor.renderOrder = 2;
  const gleam = mesh(geometry(cut(cut(s, (i) => -opening(s.P[i].x, s.P[i].y) - 0.25), (i) => 0.006 - Math.abs(s.P[i].y - 0.022 - s.P[i].x * 0.012)), -0.002), new THREE.MeshBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.3, depthWrite: false }));
  gleam.castShadow = false; gleam.renderOrder = 3;

  const tube = (pts: THREE.Vector3[], radius: number, color: string, spec = 0.2) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), pts.length * 2, radius, 8, true), toon({ color, spec, person: true }));
  tube(Array.from({ length: 64 }, (_, i) => { const r = rimAt((i / 64) * Math.PI * 2); return at(r.a, r.y, 0.001); }), 0.0042, '#14151b');
  tube(Array.from({ length: 64 }, (_, i) => { const a = -Math.PI + (i / 64) * Math.PI * 2; return at(a, low(a), -0.002); }), 0.0075, '#14151b', 0);
  // the pivots the visor turns on
  for (const k of [-1, 1]) { const p = at(k * (WIDE + 0.13), EYE_Y, 0.001), pin = mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.009, 20), toon({ color: col.trim, spec: 0.3, person: true })); pin.position.copy(p); pin.quaternion.setFromUnitVectors(V(0, 1, 0), V(p.x, 0, p.z).normalize()); }
  return group;
}
