import * as THREE from 'three';
import { arch, bake } from './toon.ts';
import { canvas, rng } from './kit.ts';
import { toolWall } from './clutter.ts';
import { INK } from './tokens.ts';

/**
 * The race workshop round the car in the configure view: a twelve-sided bay big enough that the orbit camera always stays inside it, with a painted
 * epoxy floor, walls that fall into shade below their lamps, and the kit a hover team keeps (no tyres: spare emitters and a thruster on a stand).
 */
const R = 14, H = 7.6, SIDES = 12, W = 2 * R * Math.tan(Math.PI / SIDES);
const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";
type Kind = 'door' | 'tools' | 'shelves' | 'window' | 'rack' | 'lockers' | 'screen' | 'drums';
const ROUND: Kind[] = ['door', 'tools', 'shelves', 'window', 'rack', 'lockers', 'door', 'screen', 'shelves', 'window', 'tools', 'drums'];

export function createBay(number = 47) {
  const group = new THREE.Group(), r = rng(31);
  const M = {
    steel: arch({ color: '#626b7e' }), steelD: arch({ color: '#343a4a' }), steelL: arch({ color: '#9aa4b6' }), yellow: arch({ color: '#d89a12' }), teal: arch({ color: '#1f7f7c' }),
    red: arch({ color: '#a83d30' }), blue: arch({ color: '#33588f' }), wood: arch({ color: '#8a6644' }), cream: arch({ color: '#cbbf9f' }), dark: arch({ color: '#20232e' }),
  };
  const flat = (map: THREE.Texture, o: THREE.MeshToonMaterialParameters = {}) => arch({ color: '#ffffff', map, ...o });
  const lit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const box = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  const cyl = (g: THREE.Object3D, m: THREE.Material, rad: number, len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y') => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 24), m); o.position.set(x, y, z); if (axis === 'x') o.rotation.z = Math.PI / 2; else if (axis === 'z') o.rotation.x = Math.PI / 2; g.add(o); return o; };
  const plane = (g: THREE.Object3D, m: THREE.Material, w: number, h: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.userData.noOutline = true; g.add(o); return o; };

  // ---- the floor: sealed concrete with slab joints, the painted bay the car stands in, and the pool of light over it
  const floorTex = canvas(2048, 2048, (c, w) => {
    const px = w / (2 * R * 1.05), m = w / 2;
    c.fillStyle = '#6d717d'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 2600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(20,22,32,.05)'; c.beginPath(); c.arc(r() * w, r() * w, 2 + r() * 9, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(25,28,40,.28)'; c.lineWidth = 3; for (let v = m % (3.5 * px); v < w; v += 3.5 * px) { c.beginPath(); c.moveTo(v, 0); c.lineTo(v, w); c.moveTo(0, v); c.lineTo(w, v); c.stroke(); }
    for (let i = 0; i < 14; i++) { const x = m + (r() - 0.5) * 9 * px, y = m + (r() - 0.5) * 10 * px, s = (0.15 + r() * 0.5) * px, g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(24,22,30,.2)'); g.addColorStop(1, 'rgba(24,22,30,0)'); c.fillStyle = g; c.fillRect(x - s, y - s, s * 2, s * 2); }
    // the bay: length runs along the car (+z of the bay)
    const bw = 5.2 * px, bl = 8.2 * px;
    c.strokeStyle = '#d9a11f'; c.lineWidth = 0.11 * px; c.strokeRect(m - bw / 2, m - bl / 2, bw, bl);
    c.strokeStyle = 'rgba(240,236,220,.5)'; c.lineWidth = 0.05 * px; c.strokeRect(m - bw / 2 - 0.3 * px, m - bl / 2 - 0.3 * px, bw + 0.6 * px, bl + 0.6 * px);
    c.save(); c.beginPath(); c.rect(m - bw / 2, m + bl / 2 + 0.55 * px, bw, 0.55 * px); c.clip(); c.fillStyle = '#d9a11f'; c.fillRect(0, 0, w, w); c.strokeStyle = INK; c.lineWidth = 0.22 * px; for (let x = m - bw; x < m + bw; x += 0.55 * px) { c.beginPath(); c.moveTo(x, m + bl / 2 + 1.2 * px); c.lineTo(x + 0.7 * px, m + bl / 2 + 0.45 * px); c.stroke(); } c.restore();
    c.fillStyle = 'rgba(240,236,220,.55)'; c.font = `700 ${0.85 * px}px ${FONT}`; c.textAlign = 'center'; c.fillText(String(number), m, m - bl / 2 - 0.55 * px);
    const pool = c.createRadialGradient(m, m, 1.5 * px, m, m, R * px); pool.addColorStop(0, 'rgba(255,236,200,.22)'); pool.addColorStop(0.4, 'rgba(255,236,200,.04)'); pool.addColorStop(0.62, 'rgba(12,13,24,.2)'); pool.addColorStop(1, 'rgba(12,13,24,.66)');
    c.fillStyle = pool; c.fillRect(0, 0, w, w);
  });
  floorTex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R * 1.05, 64), flat(floorTex)); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.004; floor.receiveShadow = true;
  // the soft dark where the floor is shut in under the car, on top of the key light's own shadow
  const soft = canvas(128, 256, (c) => { c.translate(64, 128); c.scale(1, 2); const g = c.createRadialGradient(0, 0, 8, 0, 0, 64); g.addColorStop(0, 'rgba(12,12,22,.6)'); g.addColorStop(0.6, 'rgba(12,12,22,.28)'); g.addColorStop(1, 'rgba(12,12,22,0)'); c.fillStyle = g; c.fillRect(-64, -64, 128, 128); });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 7.4), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, toneMapped: false })); contact.rotation.x = -Math.PI / 2; contact.position.y = 0.008;
  group.add(floor, contact);

  // ---- the walls: paint that is brightest under each wall lamp and falls into shade toward the floor and the corners
  const wallTex = canvas(512, 512, (c, w, h) => {
    const y = (m: number) => h - (m / H) * h;
    c.fillStyle = '#6b6772'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b4a53'; c.fillRect(0, y(1.25), w, h - y(1.25)); c.fillStyle = '#c9901c'; c.fillRect(0, y(1.36), w, y(1.25) - y(1.36));
    c.strokeStyle = 'rgba(20,20,32,.3)'; c.lineWidth = 2; for (let x = 0; x <= w; x += w / 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    const shade = c.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, 'rgba(14,14,26,.82)'); shade.addColorStop(0.3, 'rgba(14,14,26,.2)'); shade.addColorStop(0.55, 'rgba(14,14,26,.06)'); shade.addColorStop(1, 'rgba(14,14,26,.4)'); c.fillStyle = shade; c.fillRect(0, 0, w, h);
    const pool = c.createRadialGradient(w / 2, y(4.5), 4, w / 2, y(3.2), w * 0.55); pool.addColorStop(0, 'rgba(255,226,170,.5)'); pool.addColorStop(0.35, 'rgba(255,226,170,.16)'); pool.addColorStop(1, 'rgba(255,226,170,0)'); c.fillStyle = pool; c.fillRect(0, 0, w, h);
  });
  const wall = new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false });
  const tools = flat(canvas(1024, 512, (c, w, h) => toolWall(c, w, h)));
  const sky = new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(512, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5f7fb8'); g.addColorStop(0.6, '#d99a8a'); g.addColorStop(1, '#f0bd85'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#453a62'; for (let x = 0; x < w; x += 26) { const t = 40 + ((x * 37) % 90); c.fillRect(x, h - t, 22, t); }
    c.fillStyle = 'rgba(255,222,150,.8)'; for (let i = 0; i < 90; i++) c.fillRect((i * 53) % w, h - 8 - ((i * 29) % 80), 4, 5);
  }) });
  const trace = new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(512, 288, (c, w, h) => {
    c.fillStyle = '#0d1420'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(130,160,200,.18)'; for (let y = 24; y < h; y += 44) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    ['#19e6d2', '#f2a900', '#ff7a5c'].forEach((col, k) => { c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); for (let x = 16; x <= w - 16; x += 12) c.lineTo(x, 70 + k * 74 + Math.sin(x * 0.03 + k * 2) * 20 + Math.sin(x * 0.11 + k) * 9); c.stroke(); });
  }) });
  const banner = new THREE.MeshBasicMaterial({ toneMapped: false, map: canvas(1024, 160, (c, w, h) => { c.fillStyle = '#14121f'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9901c'; c.fillRect(0, h - 14, w, 14); c.fillStyle = '#e9dfc4'; c.font = `italic 700 88px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`HOVER RACING  ·  ${number}`, w / 2, h / 2 - 4, w - 60); }) });
  const lampGlow = lit('#ffe9bd');

  ROUND.forEach((kind, i) => {
    const a = (i / SIDES) * Math.PI * 2 + Math.PI, g = new THREE.Group(); g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.rotation.y = a + Math.PI; group.add(g); // local +z looks into the bay
    plane(g, wall, W + 0.02, H, 0, H / 2, 0);
    box(g, M.steelD, 0.34, H, 0.4, -W / 2, H / 2, 0.1);
    box(g, M.steelD, 1.5, 0.16, 0.34, 0, 4.72, 0.18); plane(g, lampGlow, 1.3, 0.1, 0, 4.62, 0.36);
    if (kind === 'door') {
      box(g, M.steelD, 5.2, 0.3, 0.3, 0, 3.75, 0.1); for (const s of [-1, 1]) box(g, M.yellow, 0.22, 3.7, 0.28, s * 2.55, 1.85, 0.12);
      for (let k = 0; k < 12; k++) box(g, k % 2 ? M.steel : M.steelL, 4.9, 0.27, 0.08, 0, 0.16 + k * 0.29, 0.05);
    } else if (kind === 'tools') {
      plane(g, tools, 4.4, 2.2, 0, 2.65, 0.06); box(g, M.wood, 4.8, 0.14, 0.95, 0, 1.02, 0.55); for (const x of [-2.2, 0, 2.2]) box(g, M.steelD, 0.14, 0.96, 0.8, x, 0.48, 0.55);
      box(g, M.red, 0.9, 0.34, 0.5, -1.4, 1.27, 0.5); box(g, M.steel, 0.5, 0.5, 0.4, 0.3, 1.35, 0.5); cyl(g, M.yellow, 0.16, 0.45, 1.5, 1.32, 0.55);
    } else if (kind === 'shelves') {
      for (const x of [-2.7, -0.9, 0.9, 2.7]) box(g, M.steelD, 0.12, 3.6, 0.9, x, 1.8, 0.5);
      for (const y of [0.3, 1.4, 2.5, 3.55]) box(g, M.yellow, 5.5, 0.08, 0.95, 0, y, 0.5);
      const cols = [M.blue, M.teal, M.cream, M.red, M.steel, M.wood];
      for (const y of [0.34, 1.44, 2.54]) for (let x = -2.3; x < 2.3; x += 0.95) if (r() < 0.82) { const hh = 0.45 + r() * 0.45; box(g, cols[Math.floor(r() * cols.length)], 0.66 + r() * 0.16, hh, 0.7, x + (r() - 0.5) * 0.1, y + hh / 2, 0.52); }
    } else if (kind === 'window') {
      plane(g, sky, 5.6, 1.9, 0, 2.85, 0.04); box(g, M.cream, 5.9, 0.14, 0.24, 0, 3.86, 0.08); box(g, M.cream, 5.9, 0.14, 0.34, 0, 1.84, 0.12);
      for (let x = -2.8; x <= 2.81; x += 1.4) box(g, M.cream, 0.1, 1.95, 0.14, x, 2.85, 0.08);
      box(g, M.wood, 3, 0.12, 0.7, -0.6, 0.62, 0.55); for (const x of [-1.9, 0.7]) box(g, M.steelD, 0.12, 0.6, 0.6, x, 0.3, 0.55); cyl(g, M.teal, 0.3, 0.9, 2.3, 0.45, 0.6);
    } else if (kind === 'rack') {
      for (const x of [-2.6, 0]) box(g, M.steelD, 0.14, 2.6, 0.8, x, 1.3, 0.5);
      for (const y of [0.55, 1.45, 2.35]) { box(g, M.steel, 2.75, 0.1, 0.85, -1.3, y - 0.2, 0.5); for (const x of [-1.95, -0.65]) { cyl(g, M.dark, 0.5, 0.2, x, y, 0.55); cyl(g, M.steelL, 0.3, 0.26, x, y, 0.55); cyl(g, M.teal, 0.12, 0.3, x, y, 0.55); } }
      cyl(g, M.steelL, 0.55, 2.1, 1.85, 1.15, 0.75, 'x'); for (const x of [0.9, 2.8]) cyl(g, M.dark, 0.62, 0.22, x, 1.15, 0.75, 'x'); cyl(g, M.yellow, 0.57, 0.3, 1.85, 1.15, 0.75, 'x');
      for (const x of [1.2, 2.5]) box(g, M.steelD, 0.16, 0.75, 0.9, x, 0.37, 0.75);
    } else if (kind === 'lockers') {
      for (let k = 0; k < 5; k++) { const x = -2 + k; box(g, k === 2 ? M.teal : M.blue, 0.94, 2.4, 0.7, x, 1.2, 0.42); for (let s = 0; s < 3; s++) box(g, M.dark, 0.5, 0.05, 0.02, x, 2.05 - s * 0.14, 0.78); box(g, M.steelL, 0.06, 0.26, 0.05, x + 0.3, 1.25, 0.8); }
      cyl(g, M.red, 0.18, 0.75, 3, 1.5, 0.25); box(g, M.dark, 0.1, 0.18, 0.1, 3, 1.95, 0.25);
    } else if (kind === 'screen') {
      box(g, M.dark, 3.5, 2.05, 0.14, 0, 2.75, 0.1); plane(g, trace, 3.3, 1.86, 0, 2.75, 0.18);
      box(g, M.steel, 3.8, 0.12, 0.9, 0, 0.98, 0.55); for (const x of [-1.75, 1.75]) box(g, M.steelD, 0.12, 0.92, 0.8, x, 0.46, 0.55);
      for (const x of [-0.8, 0.5]) { box(g, M.dark, 0.85, 0.52, 0.06, x, 1.36, 0.45).rotation.x = -0.18; box(g, M.steelD, 0.85, 0.05, 0.55, x, 1.07, 0.72); }
    } else {
      for (const [x, z, m] of [[-2.2, 0.6, M.blue], [-1.45, 0.75, M.red], [-1.85, 1.35, M.teal]] as const) { cyl(g, m, 0.36, 1.05, x, 0.52, z); for (const y of [0.3, 0.75]) cyl(g, M.steelD, 0.38, 0.06, x, y, z); }
      for (const x of [0.9, 1.35, 1.8]) { cyl(g, x === 1.35 ? M.yellow : M.steelL, 0.17, 1.55, x, 0.78, 0.35); cyl(g, M.dark, 0.07, 0.18, x, 1.64, 0.35); }
      box(g, M.wood, 1.2, 0.9, 1, 2.9, 0.45, 0.6); box(g, M.wood, 0.9, 0.7, 0.8, 2.85, 1.25, 0.55);
    }
    if (i === 0 || i === 7) plane(g, banner, 5.4, 0.85, 0, 5.45, 0.06);
  });

  // ---- overhead: a dark roof, and the strip lamps hanging over the work bay
  const roof = new THREE.Mesh(new THREE.CircleGeometry(R * 1.08, SIDES), lit('#14161f')); roof.rotation.x = Math.PI / 2; roof.position.y = H;
  const overhead = new THREE.Group(); overhead.add(roof);
  for (const [x, z] of [[-5.5, -4], [5.5, -4], [-5.5, 4], [5.5, 4]] as const) {
    box(overhead, M.steelD, 0.5, 0.18, 3, x, 5.78, z); box(overhead, lampGlow, 0.34, 0.08, 2.8, x, 5.66, z).userData.noOutline = true;
    for (const dz of [-1.1, 1.1]) box(overhead, M.steelD, 0.05, H - 5.86, 0.05, x, (H + 5.86) / 2, z + dz);
  }
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o !== floor && o !== contact) o.castShadow = false; });
  bake(group, new Set<THREE.Object3D>([floor, contact])); bake(overhead, new Set<THREE.Object3D>([roof]));
  group.add(overhead); group.visible = false;

  return {
    group,
    /** stand the bay round the car, squared to it; the lamps get out of the way of a camera looking down from above them */
    place(car: THREE.Object3D, camera: THREE.Camera) { group.position.set(car.position.x, 0, car.position.z); group.rotation.y = car.rotation.y; overhead.visible = camera.position.y < 5.2; },
  };
}
