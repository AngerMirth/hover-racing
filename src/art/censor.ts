import * as THREE from 'three';
import type { Frame3 } from './bodyloft.ts';

/**
 * The pixel censor: a block of flickering skin-toned squares over the private areas of a person with no clothes on, in the manner of life-simulation games.
 * Each block is a flat card that always faces the camera and is drawn just in front of the body, so it covers from every angle. The middle of a block never has gaps;
 * only its outermost ring of squares flickers in and out. Nothing is modelled underneath.
 */
const VERT = `
uniform vec2 uSize; uniform float uPull, uFrontOnly; varying vec2 vUv;
void main() {
  vUv = uv; float s = length(modelMatrix[0].xyz);
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float len = length(c.xyz), k = max(0.05, (len - uPull * s) / len);
  // a front-only block (the chest) is dropped when the person has their back to the camera
  if (uFrontOnly > 0.5 && dot(normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz), -c.xyz / len) < -0.82) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  c.xyz *= k;                          // pulled toward the eye along the line of sight, so it stays put on screen
  c.xy += position.xy * uSize * s * k;
  gl_Position = projectionMatrix * c;
}`;
const FRAG = `
uniform vec3 uSkin; uniform float uTime; uniform vec2 uCells; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  vec2 cell = min(floor(vUv * uCells), uCells - 1.0);
  float t = mod(floor(uTime * 7.0), 97.0);
  bool edge = cell.x < 0.5 || cell.y < 0.5 || cell.x > uCells.x - 1.5 || cell.y > uCells.y - 1.5;
  if (edge && h(cell + t * 1.7) < 0.45) discard;
  gl_FragColor = vec4(uSkin * (0.68 + 0.62 * h(cell * 1.31 + t)), 1.0);
  #include <colorspace_fragment>
}`;

export function createCensor(hips: THREE.Object3D, chest: THREE.Object3D) {
  const geo = new THREE.PlaneGeometry(1, 1), time = { value: 0 }, skin = { value: new THREE.Color() };
  const block = (parent: THREE.Object3D, cells: [number, number], pull: number, frontOnly: boolean) => {
    const size = { value: new THREE.Vector2(1, 1) };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSize: size, uPull: { value: pull }, uFrontOnly: { value: frontOnly ? 1 : 0 }, uCells: { value: new THREE.Vector2(...cells) }, uTime: time, uSkin: skin } }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 3; m.userData.censor = true; parent.add(m);
    return { m, size: size.value };
  };
  const pelvis = block(hips, [9, 7], 0.24, false), bust = block(chest, [8, 5], 0.2, true);
  pelvis.m.position.set(0, -0.07, 0); bust.m.position.set(0, 0.083, 0.06);
  return {
    set(on: boolean, f: Frame3, tone: string) {
      pelvis.m.visible = on; bust.m.visible = on && f.sex === 'f';
      pelvis.size.set(0.46 * Math.max(1, f.hips), 0.3); bust.size.set(0.44 * Math.max(1, f.shoulders), 0.26);
      skin.value.set(tone);
    },
    tick(t: number) { time.value = t; },
  };
}
