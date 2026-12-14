import * as THREE from 'three';
import { toon } from './toon.ts';
import { buildPits } from './pits.ts';
import { createMechanic } from './figure.ts';
import type { WingCtx } from './wing.ts';

/**
 * Experimental pit-lane pass.
 *
 * This is deliberately a separate entry point. It reuses the game's current pit-lane
 * foundation, then adds a more legible team operating area: a strong garage apron,
 * a service canopy, pit-crew stations, equipment clusters and clearer visual hierarchy.
 *
 * Nothing imports this module yet. Claude can opt into it by changing the existing
 * buildPits import/call after reviewing the result. The existing pits.ts is untouched.
 */
export function buildPitLaneExperiment(k: WingCtx) {
  // Keep the current scene's established coordinates, materials, track markings,
  // neighbouring garages and circuit dressing as the compatibility foundation.
  buildPits(k);

  const { box, cyl, M, wing: W } = k;
  const ink = toon({ color: '#252638', spec: 0.05 });
  const canopy = toon({ color: '#20283b', spec: 0.15 });
  const canopyTop = toon({ color: '#e8e2d5', spec: 0.12 });
  const amber = toon({ color: '#f2a900', spec: 0.25 });
  const red = toon({ color: '#c8402f', spec: 0.2 });
  const pale = toon({ color: '#eef0f4', spec: 0.12 });
  const rubber = M.rubber ?? toon({ color: '#25252b', spec: 0 });
  const addBox = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = W) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };
  const addCylinder = (r: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = W) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), m);
    o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };

  // A bold, shallow service canopy makes the team's garage/apron read as the focal
  // point instead of letting the viewer's eye disappear into empty pit-lane asphalt.
  const canopyGroup = new THREE.Group();
  W.add(canopyGroup);
  for (const x of [-4.15, 4.15]) {
    addBox(0.16, 3.1, 0.16, ink, x, 1.05, 5.15, canopyGroup);
    addBox(0.28, 0.12, 0.28, amber, x, 0.12, 5.15, canopyGroup);
  }
  addBox(8.6, 0.22, 3.4, canopyTop, 0, 2.72, 5.15, canopyGroup);
  addBox(8.7, 0.12, 0.18, red, 0, 2.57, 6.82, canopyGroup);
  addBox(8.7, 0.12, 0.18, amber, 0, 2.57, 3.48, canopyGroup);
  // Underside ribs and lights add scale and make the shelter read as a real structure.
  for (let x = -3.5; x <= 3.51; x += 1.0) {
    addBox(0.07, 0.08, 3.05, ink, x, 2.57, 5.15, canopyGroup);
  }
  for (const x of [-2.7, 0, 2.7]) {
    addBox(0.72, 0.045, 0.22, pale, x, 2.56, 5.15, canopyGroup);
    addBox(0.78, 0.045, 0.26, amber, x, 2.52, 5.15, canopyGroup);
  }

  // Garage apron: a framed work zone and a painted team identity strip.
  addBox(9.0, 0.035, 0.12, amber, 0, -0.425, 6.98);
  addBox(0.12, 0.035, 3.15, amber, -4.44, -0.425, 5.4);
  addBox(0.12, 0.035, 3.15, amber, 4.44, -0.425, 5.4);
  addBox(9.0, 0.035, 0.12, amber, 0, -0.425, 3.82);

  // Compact, readable pit equipment clusters. Each cluster has a different silhouette
  // and colour so it reads as purposeful kit rather than generic scattered clutter.
  const trolley = (x: number, z: number, accent: THREE.Material) => {
    addBox(1.05, 0.12, 0.66, ink, x, -0.12, z);
    addBox(0.88, 0.42, 0.52, accent, x, 0.14, z);
    addBox(0.78, 0.06, 0.46, pale, x, 0.38, z);
    for (const dx of [-0.38, 0.38]) for (const dz of [-0.22, 0.22]) {
      addCylinder(0.11, 0.08, rubber, x + dx, -0.34, z + dz);
    }
    addBox(0.08, 0.72, 0.08, ink, x - 0.48, 0.45, z);
    addBox(0.72, 0.08, 0.08, ink, x - 0.12, 0.78, z);
  };
  trolley(-5.9, 6.15, M.teal ?? amber);
  trolley(5.9, 6.2, red);

  // Upright wheel stacks with bright sidewall bands, staged beside the service zone.
  const wheelStack = (x: number, z: number, count: number, side: THREE.Material) => {
    for (let i = 0; i < count; i++) {
      const g = new THREE.TorusGeometry(0.36, 0.14, 8, 20);
      const m = new THREE.Mesh(g, rubber);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, -0.34 + i * 0.29, z);
      m.castShadow = true;
      m.receiveShadow = true;
      W.add(m);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.025, 6, 20), side);
      band.rotation.x = Math.PI / 2;
      band.position.copy(m.position);
      band.position.y += 0.025;
      W.add(band);
    }
  };
  wheelStack(-7.4, 6.3, 3, amber);
  wheelStack(7.4, 6.35, 3, red);

  // Small pit-board stand and board, facing the garage/apron rather than the track.
  addBox(0.12, 1.05, 0.12, ink, -2.9, 0.52, 8.5);
  addBox(1.45, 0.95, 0.12, ink, -2.9, 1.52, 8.5);
  addBox(1.28, 0.78, 0.035, amber, -2.9, 1.52, 8.42);
  addBox(0.95, 0.12, 0.045, pale, -2.9, 1.68, 8.39);
  addBox(0.72, 0.09, 0.045, red, -2.9, 1.43, 8.39);
  addBox(0.42, 0.07, 0.045, pale, -2.9, 1.2, 8.39);
  addBox(0.42, 0.12, 0.12, ink, -2.9, -0.08, 8.5);

  // Two crew members give the apron human scale. They use the game's existing
  // character rig and animation vocabulary, but remain presentation-only.
  const crew = [
    { x: -1.9, z: 6.55, yaw: Math.PI * 0.78, seed: 417, suit: '#e84a36', hi: '#f2a900' },
    { x: 2.15, z: 7.1, yaw: -Math.PI * 0.72, seed: 829, suit: '#344c70', hi: '#7ff3e8' },
  ].map((p, i) => {
    const fig = createMechanic({ look: {
      skin: i === 0 ? '#d59b75' : '#8a5a3c',
      shade: i === 0 ? '#b87c5b' : '#6e432b',
      suit: p.suit,
      suitD: i === 0 ? '#9f342b' : '#24364f',
      hi: p.hi,
      hair: i === 0 ? '#34251f' : '#17151e',
      hairD: '#43352e',
      hairHi: '#c9ced8',
      iris: '#2f4f7a',
    } });
    fig.group.position.set(p.x, -0.48, p.z);
    fig.group.rotation.y = p.yaw;
    fig.group.scale.setScalar(0.94);
    W.add(fig.group);
    return { fig, ...p };
  });

  // Static visual details remain baked by the caller's existing scene pipeline.
  // The optional updater is intentionally tiny and can be called from the existing
  // diorama update loop if Claude wants subtle idle movement.
  let last = 0;
  return {
    crew,
    update(t: number) {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      for (const [i, c] of crew.entries()) {
        c.fig.animate({
          t, dt, seed: c.seed, speed: 0, phase: 0,
          lean: i === 0 ? 0.04 : 0,
          armL: { kind: i === 0 ? 'tool' : 'hip' },
          armR: { kind: i === 0 ? 'tool' : 'world', at: new THREE.Vector3(c.x + 0.25, 1.05, c.z + 0.6) },
          look: new THREE.Vector3(c.x + (i === 0 ? 0.5 : -0.5), 1.1, c.z + 0.5),
          mood: 'focused', blink: Math.sin(t * 0.7 + c.seed) > 0.985,
          gesture: null,
        });
      }
    },
  };
}
