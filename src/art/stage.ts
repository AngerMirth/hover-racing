import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { canvas } from './kit.ts';
import { LIGHT, LIGHT_DIR, PALETTE } from './tokens.ts';

/** One renderer shared by the hangar turntable and the workshop composite. */
export function createStage() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.62;
  const key = new THREE.DirectionalLight(LIGHT.key, LIGHT.keyPower); key.position.copy(LIGHT_DIR).multiplyScalar(11); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 1.5;
  const back = new THREE.DirectionalLight(PALETTE.sky, 0.7); back.position.set(6, 3, -7);
  const hemi = new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, LIGHT.hemi); scene.add(key, back, hemi);
  /** 0 = the garage's own evening light, 1 = the workshop's: a higher, whiter key, a neutral bounce off the floor and walls, and softer shadows */
  const mix = (m: THREE.Color, a: string, b: string, e: number) => m.set(a).lerp(tmp.set(b), e), tmp = new THREE.Color(), dir = new THREE.Vector3(), BAY_DIR = new THREE.Vector3(-0.34, 0.86, 0.38).normalize();
  const bayLight = (e: number) => {
    const far = key.position.length() || 11; key.position.copy(dir.copy(LIGHT_DIR).lerp(BAY_DIR, e).normalize().multiplyScalar(far));
    mix(key.color, LIGHT.key, '#fff0d8', e); mix(hemi.color, LIGHT.sky, '#e4ebf6', e); mix(hemi.groundColor, LIGHT.ground, '#8d8074', e); hemi.intensity = LIGHT.hemi + 0.4 * e;
    mix(back.color, PALETTE.sky, '#c7d6ff', e); back.intensity = 0.7 + 0.4 * e; scene.environmentIntensity = 0.62 + 0.14 * e; key.shadow.radius = 1.5 + 2.5 * e;
  };
  const deck = canvas(1024, 1024, (c) => {
    const g = c.createRadialGradient(512, 512, 50, 512, 512, 512); g.addColorStop(0, '#2a303c'); g.addColorStop(0.75, '#222834'); g.addColorStop(1, '#171b24'); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024);
    c.strokeStyle = 'rgba(150,175,205,.13)'; c.lineWidth = 2; for (let i = 0; i <= 1024; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 1024); c.moveTo(0, i); c.lineTo(1024, i); c.stroke(); }
    c.strokeStyle = '#ffb21e'; c.lineWidth = 7; c.setLineDash([60, 22]); c.beginPath(); c.arc(512, 512, 455, 0, 7); c.stroke();
    c.setLineDash([]); c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3; c.beginPath(); c.arc(512, 512, 480, 0, 7); c.stroke();
  });
  const hangar = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6.4, 96), new THREE.MeshStandardMaterial({ map: deck, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.4 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; hangar.add(floor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.4, color: PALETTE.shadow }));
  catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; catcher.visible = false;
  scene.add(hangar, catcher);
  return { renderer, scene, camera, hangar, catcher, key, bayLight };
}
