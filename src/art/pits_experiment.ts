import * as THREE from 'three';
import { toon } from './toon.ts';
import { canvas } from './kit.ts';
import { createMechanic } from './figure.ts';
import type { WingCtx } from './wing.ts';

/**
 * Independent pit-lane concept by ChatGPT.
 *
 * This is a replacement environment, not a modification or extension of buildPits().
 * It keeps the established world footprint and WingCtx contract so the diorama can
 * swap it in without changing the game or its scene lifecycle.
 */
export function buildPitLaneExperiment(k: WingCtx) {
  const W = k.wing;
  const ink = toon({ color: '#222638', spec: 0.05 });
  const asphalt = toon({ color: '#454b59', spec: 0 });
  const concrete = toon({ color: '#c4c7c9', spec: 0.08 });
  const cream = toon({ color: '#eee8d8', spec: 0.12 });
  const charcoal = toon({ color: '#252b3b', spec: 0.1 });
  const orange = toon({ color: '#f07832', spec: 0.18 });
  const amber = toon({ color: '#f3b52b', spec: 0.18 });
  const teal = toon({ color: '#4dd6c8', spec: 0.18 });
  const red = toon({ color: '#d94b3d', spec: 0.18 });
  const blue = toon({ color: '#456eae', spec: 0.18 });
  const rubber = k.M.rubber ?? toon({ color: '#20232b', spec: 0 });
  const white = toon({ color: '#f4f0e8', spec: 0.08 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = W) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };
  const cyl = (r: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = W) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), m);
    o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
  };
  const plane = (w: number, h: number, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; W.add(o); k.flat.push(o); return o;
  };

  // One continuous miniature circuit apron: the painted surface carries the layout,
  // while raised structures give the garage and pit lane a strong diorama silhouette.
  const ground = canvas(2048, 1536, (c, w, h) => {
    c.fillStyle = '#555b68'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(12,16,25,.045)';
      c.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 2 + Math.random() * 3);
    }
    const px = (x: number) => (x + 22) / 44 * w;
    const pz = (z: number) => (z + 6.6) / 31 * h;
    c.fillStyle = '#373d4a'; c.fillRect(0, pz(10.7), w, pz(14.5) - pz(10.7));
    c.fillStyle = '#f3b52b'; c.fillRect(0, pz(10.7), w, 7);
    c.fillStyle = '#f1eee5'; c.fillRect(0, pz(14.5), w, 7);
    c.fillStyle = '#464c59'; c.fillRect(0, pz(16.1), w, pz(21.8) - pz(16.1));
    for (let x = -22; x < 22; x += 1.25) {
      c.fillStyle = Math.floor((x + 22) / 1.25) % 2 ? '#f1eee5' : '#d94b3d';
      c.fillRect(px(x), pz(16.1), px(x + 1.25) - px(x), pz(16.55) - pz(16.1));
      c.fillRect(px(x), pz(21.35), px(x + 1.25) - px(x), pz(21.8) - pz(21.35));
    }
    c.strokeStyle = 'rgba(245,243,235,.8)'; c.lineWidth = 5;
    c.setLineDash([36, 28]); c.beginPath(); c.moveTo(0, pz(18.9)); c.lineTo(w, pz(18.9)); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#68a66a'; c.fillRect(0, pz(21.8), w, h - pz(21.8));
    // Apron box and pit crew safety boundary.
    c.strokeStyle = '#f3b52b'; c.lineWidth = 8; c.strokeRect(px(-5.2), pz(4.4), px(5.2) - px(-5.2), pz(10.25) - pz(4.4));
    c.strokeStyle = '#f1eee5'; c.lineWidth = 5; c.strokeRect(px(-4.5), pz(5.1), px(4.5) - px(-4.5), pz(9.7) - pz(5.1));
    c.fillStyle = 'rgba(245,243,235,.8)'; c.font = 'bold 48px sans-serif'; c.textAlign = 'center';
    c.fillText('PIT BOX 07', px(0), pz(10.0));
    c.fillText('FAST LANE', px(-14), pz(12.8));
    c.fillText('CIRCUIT', px(15), pz(19.5));
  });
  plane(44, 31, k.lit(ground, 1.08), 0, -0.475, 8.9);
  box(44, 0.72, 31, asphalt, 0, -0.86, 8.9);
  box(44.2, 0.12, 31.2, ink, 0, -1.25, 8.9);

  // Pit garages: a compact row of distinct team bays behind the working apron.
  // The player's own bay is deliberately central and visually dominant.
  const garage = (x: number, width: number, accent: THREE.Material, number: string) => {
    box(width, 4.5, 0.32, charcoal, x, 2.0, 0.35);
    box(width + 0.18, 0.2, 0.48, accent, x, 4.35, 0.35);
    box(width - 0.45, 3.55, 0.06, cream, x, 2.05, 0.55);
    box(width - 0.75, 2.9, 0.08, charcoal, x, 1.9, 0.61);
    box(width - 0.75, 0.16, 0.12, accent, x, 0.52, 0.68);
    box(0.95, 0.62, 0.08, accent, x - width / 2 + 0.72, 3.85, 0.68);
    box(0.72, 0.42, 0.09, white, x - width / 2 + 0.72, 3.85, 0.75);
    // Number plaque.
    box(0.72, 0.48, 0.08, ink, x + width / 2 - 0.62, 3.85, 0.69);
    void number;
  };
  garage(-15.5, 7.0, blue, '14');
  garage(0, 10.8, orange, '07');
  garage(15.5, 7.0, teal, '22');

  // The team's pit canopy: a bold cantilevered roof with exposed trusses and a
  // deep coloured fascia. It frames the car rather than covering the whole scene.
  const canopy = new THREE.Group(); W.add(canopy);
  for (const x of [-5.65, 5.65]) {
    box(0.22, 3.25, 0.22, ink, x, 1.15, 5.5, canopy);
    box(0.46, 0.16, 0.46, amber, x, 0.08, 5.5, canopy);
    box(0.12, 2.8, 0.12, teal, x, 1.2, 5.5, canopy);
  }
  box(12.0, 0.28, 5.1, cream, 0, 2.85, 5.5, canopy);
  box(12.15, 0.34, 0.28, orange, 0, 2.62, 8.0, canopy);
  box(12.15, 0.34, 0.28, teal, 0, 2.62, 3.0, canopy);
  for (let x = -5.2; x <= 5.21; x += 1.3) {
    box(0.1, 0.1, 4.8, ink, x, 2.61, 5.5, canopy);
  }
  for (const x of [-3.8, 0, 3.8]) {
    box(1.15, 0.06, 0.42, ink, x, 2.48, 5.5, canopy);
    box(0.88, 0.035, 0.25, white, x, 2.43, 5.5, canopy);
  }

  // Pit car: a low, wide hover racer with a sculpted nose, canopy and four lift pods.
  const car = new THREE.Group(); W.add(car); car.position.set(0.15, -0.12, 7.0);
  const hull = new THREE.Shape();
  hull.moveTo(-2.45, -1.05); hull.lineTo(-1.5, -1.28); hull.lineTo(1.55, -1.18);
  hull.lineTo(2.35, -0.55); hull.lineTo(2.55, 0.25); hull.lineTo(1.45, 0.92);
  hull.lineTo(-1.45, 0.9); hull.lineTo(-2.5, 0.25); hull.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(hull, { depth: 0.42, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.1, bevelThickness: 0.08 }), orange);
  body.rotation.x = Math.PI / 2; body.position.y = 0.38; body.castShadow = true; car.add(body);
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 8), teal);
  cockpit.scale.set(1.0, 0.32, 0.68); cockpit.position.set(0.25, 0.86, 0.0); cockpit.castShadow = true; car.add(cockpit);
  box(2.0, 0.12, 0.18, ink, 0, 0.42, 0.96, car);
  box(0.22, 0.5, 0.16, white, -2.05, 0.42, 0.05, car);
  for (const x of [-1.8, 1.8]) for (const z of [-0.78, 0.78]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.48, 10), charcoal);
    pod.position.set(x, 0.1, z); pod.castShadow = true; car.add(pod);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 6, 16), teal);
    glow.rotation.x = Math.PI / 2; glow.position.set(x, -0.05, z); car.add(glow);
  }
  // Nose chevron and tail fin.
  box(0.16, 0.06, 1.2, white, -2.15, 0.62, 0, car);
  box(0.18, 0.55, 1.5, ink, 2.05, 0.55, 0, car);

  // A readable pit crew vignette: one wheel tech, one engineer at the nose,
  // one marshal with a board, and a team member monitoring the car.
  const crewSpecs = [
    { x: -3.15, z: 6.25, yaw: 0.5, suit: '#f07832', hi: '#f3b52b' },
    { x: 3.0, z: 6.55, yaw: -0.65, suit: '#30496d', hi: '#4dd6c8' },
    { x: -2.7, z: 8.75, yaw: 2.7, suit: '#30496d', hi: '#f3b52b' },
    { x: 3.3, z: 8.55, yaw: -2.5, suit: '#f07832', hi: '#4dd6c8' },
  ];
  for (const [i, p] of crewSpecs.entries()) {
    const fig = createMechanic({ look: {
      skin: i % 2 ? '#8a5a3c' : '#d59b75',
      shade: i % 2 ? '#6e432b' : '#b87c5b',
      suit: p.suit, suitD: '#242b3c', hi: p.hi,
      hair: i % 2 ? '#17151e' : '#34251f', hairD: '#43352e',
      hairHi: '#c9ced8', iris: '#2f4f7a',
    } });
    fig.group.position.set(p.x, -0.48, p.z);
    fig.group.rotation.y = p.yaw;
    fig.group.scale.setScalar(0.98);
    W.add(fig.group);
  }

  // Purposeful support stations around the pit box.
  const trolley = (x: number, z: number, accent: THREE.Material) => {
    box(1.1, 0.12, 0.72, ink, x, -0.18, z);
    box(0.94, 0.55, 0.58, accent, x, 0.12, z);
    box(0.84, 0.06, 0.5, white, x, 0.43, z);
    for (const dx of [-0.4, 0.4]) for (const dz of [-0.25, 0.25]) cyl(0.12, 0.08, rubber, x + dx, -0.34, z + dz);
  };
  trolley(-7.1, 7.1, blue); trolley(7.1, 7.1, teal);
  const tyres = (x: number, z: number, accent: THREE.Material) => {
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 8, 18), rubber);
      t.rotation.x = Math.PI / 2; t.position.set(x, -0.28 + i * 0.3, z); t.castShadow = true; W.add(t);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 6, 18), accent);
      band.rotation.x = Math.PI / 2; band.position.set(x, -0.25 + i * 0.3, z); W.add(band);
    }
  };
  tyres(-8.6, 6.4, orange); tyres(8.6, 6.4, teal);

  // Pit wall and timing stand separate the working lane from the circuit.
  box(43.0, 1.15, 0.72, concrete, 0, 0.08, 15.0);
  box(43.2, 0.16, 0.84, orange, 0, 0.72, 15.0);
  box(43.0, 0.1, 0.12, ink, 0, 1.35, 14.7);
  for (let x = -20; x <= 20; x += 2.5) {
    const pane = box(0.08, 1.05, 0.06, teal, x, 1.9, 14.68); pane.castShadow = false;
  }
  // Timing tower on the far right, with three angled-looking telemetry screens.
  box(4.5, 2.6, 2.2, charcoal, 15.4, 2.05, 15.8);
  box(4.7, 0.18, 2.4, amber, 15.4, 3.4, 15.8);
  for (const x of [14.0, 15.4, 16.8]) {
    box(1.12, 0.72, 0.1, ink, x, 2.55, 14.64);
    box(0.98, 0.56, 0.035, teal, x, 2.55, 14.57);
  }

  // A gantry, signal lights and a little grandstand establish the venue beyond.
  for (const x of [-18.5, 18.5]) {
    box(0.22, 4.0, 0.22, ink, x, 1.55, 18.2);
    box(0.42, 0.16, 0.42, amber, x, 3.55, 18.2);
  }
  box(37.2, 0.42, 0.36, charcoal, 0, 3.45, 18.2);
  for (let i = 0; i < 5; i++) {
    box(0.42, 0.42, 0.18, [red, amber, teal, red, amber][i], -1.0 + i * 0.5, 3.45, 18.0);
  }
  for (let x = -19; x <= -12; x += 1.4) {
    box(1.25, 0.28, 0.9, blue, x, 0.18, 23.0);
    box(1.25, 0.28, 0.9, red, x, 0.48, 23.0);
    box(1.25, 0.28, 0.9, amber, x, 0.78, 23.0);
  }
  // Trackside flags add small, readable colour notes at the back edge.
  for (const [i, x] of [-16, -7, 7, 16].entries()) {
    cyl(0.055, 4.0, ink, x, 1.55, 22.2);
    const flag = box(1.0, 0.62, 0.05, [orange, teal, red, blue][i], x + 0.5, 3.35, 22.2);
    flag.rotation.y = -0.08;
  }
}
