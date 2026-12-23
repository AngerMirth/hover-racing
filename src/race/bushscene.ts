/** Dresses the country road of the opening race: fences, guide posts, gum trees, scrub, windmills, tanks, sheds, the finish banner and a few locals. */
import * as THREE from 'three';
import { canvas, rng } from '../art/kit.ts';
import { outlineHull, type ToonOptions } from '../art/toon.ts';
import { type Spot, makeScatter } from './scatter.ts';
import { type Track, halfAt, project, sampleAt } from './track.ts';
import { bushCrash, bushMarks } from './bush.ts';

const FONT = "'Chakra Petch', 'Arial Narrow', sans-serif";
const repeat = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

export const BUSH_LAND = { base: '#b9a35e', patch: ['#a79a50', '#c8b06c', '#97913f'], blade: '#7c7a38', tint: ['#ffffff', '#f3e1b6', '#e5c592', '#d1a87a'] };

/** the dirt road (u across the road, v along it): red earth, two wheel ruts a side, loose stones */
export function dirtTexture() {
  const r = rng(41);
  return repeat(canvas(512, 512, (c) => {
    c.fillStyle = '#b56f49'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) { c.fillStyle = i % 2 ? 'rgba(150,84,54,.35)' : 'rgba(214,148,102,.35)'; c.beginPath(); c.ellipse(r() * 512, r() * 512, 8 + r() * 30, 20 + r() * 60, 0, 0, 7); c.fill(); }
    for (const x of [112, 196, 316, 400]) { c.fillStyle = 'rgba(105,58,40,.38)'; c.fillRect(x - 20, 0, 40, 512); c.fillStyle = 'rgba(222,165,118,.45)'; c.fillRect(x - 26, 0, 6, 512); }
    for (let i = 0; i < 520; i++) { const x = r() * 512, y = r() * 512, s = 1.5 + r() * 3; c.fillStyle = r() < 0.5 ? '#8a5238' : '#e2b184'; c.fillRect(x, y, s, s); }
    c.fillStyle = '#cf9a66'; c.fillRect(0, 0, 26, 512); c.fillRect(486, 0, 26, 512); // the loose edge the wheels have thrown out
  }));
}
/** the gravel shoulder between the road and the fence, with tufts of dry grass */
export function shoulderTexture() {
  const r = rng(43);
  return repeat(canvas(256, 256, (c) => {
    c.fillStyle = '#c29b63'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) { c.fillStyle = r() < 0.5 ? '#a98450' : '#d9bd83'; c.fillRect(r() * 256, r() * 256, 3, 3); }
    c.strokeStyle = '#8f8a3e'; c.lineWidth = 3; for (let i = 0; i < 46; i++) { const x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x - 7, y - 8); c.lineTo(x, y); c.lineTo(x + 2, y - 12); c.moveTo(x, y); c.lineTo(x + 8, y - 7); c.stroke(); }
  }));
}

export interface BushDeps {
  scene: THREE.Scene; t: Track; tn: (color: string, o?: ToonOptions) => THREE.MeshToonMaterial; landY: (x: number, z: number) => number;
  ribbon: (from: number, to: number, at: (s: number, i: number) => [number, number], m: THREE.Material, ds?: number) => THREE.Mesh;
}

export function dressBush({ scene, t, tn, landY, ribbon }: BushDeps) {
  const r = rng(91), scatter = makeScatter(scene), m = bushMarks(t), crash = bushCrash(t, m), L = t.length;
  const inked = <T extends THREE.Mesh>(o: T) => { const h = outlineHull([o.geometry]); if (h) o.add(h); return o; };
  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, ink = true, shadow = true) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return ink ? inked(o) : o; };
  /** road frame at distance s, `lat` metres to the left */
  const at = (s: number, lat: number) => { const a = sampleAt(t, ((s % L) + L) % L); return { x: a.x + a.tz * lat, z: a.z - a.tx * lat, ry: Math.atan2(a.tx, a.tz) }; };
  const lateral = (x: number, z: number) => { const q = project(t, x, z).sample; return { d: Math.hypot(x - q.x, z - q.z), s: q.s }; };
  // only the stretch that is ever seen gets dressed (a little before where the field starts, to past the finish)
  const FROM = L - m.run - 420, TO = L + 460;
  const animate: ((time: number, dt: number) => void)[] = [];
  // the places nothing may grow: the rival's way off the road, and the view from the wreck down to the finish banner
  const fin = at(0, 0), eye = { x: crash.rest.x + (crash.rest.x - fin.x) * 0.06, z: crash.rest.z + (crash.rest.z - fin.z) * 0.06 };
  const nearLine = (x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }, w: number) => { const dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a.x - dx * u, z - a.z - dz * u) < w; };
  const kept = (x: number, z: number) => Math.hypot(x - crash.tank.x, z - crash.tank.z) < 20 || nearLine(x, z, eye, fin, 14) || nearLine(x, z, crash.off(0, 0), crash.tank, 10);

  // ---- post-and-wire fences both sides, at the line the cars cannot pass
  const timber = tn('#8a6446'), wire = new THREE.MeshBasicMaterial({ color: '#5a5560', side: THREE.DoubleSide });
  const fenceLat = (s: number) => halfAt(t, ((s % L) + L) % L) + 0.5;
  // the section the rival goes through is built of single pieces, so it can fly apart
  const gapFrom = m.bendIn + 24, gapTo = m.bendIn + 52, posts: Spot[] = [], loose: THREE.Mesh[] = [], gapWires: THREE.Object3D[] = [];
  const postGeo = () => new THREE.CylinderGeometry(0.11, 0.13, 1.25, 7);
  for (let s = FROM; s < TO; s += 5) for (const side of [1, -1]) {
    const p = at(s, side * fenceLat(s)), sm = ((s % L) + L) % L;
    if (side === crash.outside && sm > gapFrom && sm < gapTo) loose.push(mesh(postGeo(), timber, scene, p.x, 0.6, p.z));
    else posts.push({ x: p.x, y: 0.6, z: p.z, ry: p.ry });
  }
  scatter(postGeo(), timber, posts, true, true);
  for (const side of [1, -1]) for (const y of [0.42, 0.74, 1.06]) {
    const strip = (a: number, b: number) => ribbon(a, b, (s, i) => [side * fenceLat(s), y + i * 0.035], wire, 5);
    if (side === crash.outside) { const w = strip(gapFrom, gapTo); scene.add(strip(FROM, gapFrom), w, strip(gapTo, TO)); gapWires.push(w); }
    else scene.add(strip(FROM, TO));
  }
  // guide posts (white, with a red reflector): the thing that tells you how fast you are going out here
  const guides: Spot[] = [], caps: Spot[] = [];
  for (let s = FROM; s < TO; s += 24) for (const side of [1, -1]) { const p = at(s, side * (t.core + 0.7)); if (kept(p.x, p.z) && side === crash.outside) continue; guides.push({ x: p.x, y: 0.5, z: p.z, ry: p.ry }); caps.push({ x: p.x, y: 0.88, z: p.z, ry: p.ry }); }
  scatter(new THREE.BoxGeometry(0.14, 1, 0.07), tn('#f2ecdc'), guides, true, true);
  scatter(new THREE.BoxGeometry(0.16, 0.14, 0.09), new THREE.MeshBasicMaterial({ color: '#e8412f', toneMapped: false }), caps);

  // ---- gum trees: a pale leaning trunk, a fork, and loose clumps of grey-green leaves high up
  const trunks: Spot[] = [], limbs: Spot[] = [], clumps: Spot[] = [], greens = ['#6f8a4e', '#819a55', '#5f7d52', '#93a35c', '#748f62'];
  const gum = (x: number, z: number, k: number) => {
    const y = landY(x, z), ry = r() * 6.28, h = 5.5 * k, lx = Math.sin(ry), lz = Math.cos(ry);
    trunks.push({ x, y: y + h / 2, z, sx: k, sy: k, sz: k, ry, c: r() < 0.5 ? '#e6d8c4' : '#cbb49c' });
    limbs.push({ x: x + lx * 0.55 * k, y: y + h * 0.9, z: z + lz * 0.55 * k, sx: k, sy: k, sz: k, ry, c: '#d4c2aa' });
    for (let i = 0; i < 4; i++) { const a = ry + i * 1.9 + r(), d = (i ? 1.1 + r() * 1.3 : 0.2) * k; clumps.push({ x: x + Math.sin(a) * d, y: y + h + (i ? r() * 1.4 - 0.2 : 1.5) * k, z: z + Math.cos(a) * d, sx: k * (0.8 + r() * 0.6), sy: k * (0.55 + r() * 0.3), sz: k * (0.8 + r() * 0.6), ry: r() * 6, c: greens[(r() * greens.length) | 0] }); }
  };
  for (let s = FROM - 100; s < TO + 200; s += 7 + r() * 9) for (let n = r() < 0.3 ? 3 : 1; n > 0; n--) {
    const side = r() < 0.5 ? 1 : -1, p = at(s + r() * 8, side * (fenceLat(s) + 3 + r() * r() * 70));
    const q = lateral(p.x, p.z); if (q.d < halfAt(t, q.s) + 3 || kept(p.x, p.z)) continue;
    gum(p.x, p.z, 0.75 + r() * 0.75);
  }
  for (let tries = 0, n = 0; n < 360 && tries < 6000; tries++) { // the paddocks beyond, thinner
    const p = at(FROM + r() * (TO - FROM), (r() < 0.5 ? 1 : -1) * (80 + r() * 260)); if (lateral(p.x, p.z).d < 70) continue; gum(p.x, p.z, 0.8 + r() * 0.9); n++;
  }
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 5.5, 7), limbGeo = new THREE.CylinderGeometry(0.09, 0.16, 2.6, 6).rotateX(0.55);
  scatter(trunkGeo, tn('#ffffff', { scenery: { base: -2.75, h: 3, lo: 0.7 } }), trunks, true, true);
  scatter(limbGeo, tn('#ffffff'), limbs, true, true);
  scatter(new THREE.IcosahedronGeometry(1.75, 0), tn('#ffffff', { scenery: { base: -1.75, h: 3, lo: 0.6, hi: 1.14 } }), clumps, true, true);

  // ---- scrub, dry tussocks and stones along the fences
  const bushes: Spot[] = [], tufts: Spot[] = [], stones: Spot[] = [], scrub = ['#8b9a58', '#a2a86a', '#7a8c5e', '#b59a54'], straw = ['#d8bd68', '#c4a84e', '#e3ce84'];
  for (let s = FROM; s < TO; s += 3.1) {
    const side = r() < 0.5 ? 1 : -1, p = at(s, side * (fenceLat(s) + 0.8 + r() * 12)), y = landY(p.x, p.z);
    if (lateral(p.x, p.z).d < halfAt(t, lateral(p.x, p.z).s) + 0.8 || kept(p.x, p.z)) continue;
    const u = r();
    if (u < 0.3) { const k = 0.5 + r() * 0.8; bushes.push({ x: p.x, y: y + 0.3 * k, z: p.z, sx: k, sy: k * 0.7, sz: k, ry: r() * 6, c: scrub[(r() * 4) | 0] }); }
    else if (u < 0.88) for (let j = 0; j < 3; j++) { const k = 0.6 + r() * 0.7; tufts.push({ x: p.x + r() * 1.6 - 0.8, y: y + 0.28 * k, z: p.z + r() * 1.6 - 0.8, sx: k, sy: k, sz: k, ry: r() * 6, c: straw[(r() * 3) | 0] }); }
    else { const k = 0.3 + r() * 0.8; stones.push({ x: p.x, y: y + 0.2 * k, z: p.z, sx: k * 1.4, sy: k * 0.7, sz: k, ry: r() * 6, c: r() < 0.5 ? '#b5785a' : '#9c7a66' }); }
  }
  scatter(new THREE.IcosahedronGeometry(0.9, 0), tn('#ffffff'), bushes, true, true);
  scatter(new THREE.ConeGeometry(0.34, 0.62, 5), tn('#ffffff'), tufts, false, true);
  scatter(new THREE.DodecahedronGeometry(0.6, 0), tn('#ffffff'), stones, true, true);

  // ---- windmills (the farm kind: a lattice tower, a ring of blades and a tail)
  const steel = tn('#8f98a6'), tin = tn('#c8ccd2');
  const windmill = (s: number, lat: number) => {
    const p = at(s, lat), g = new THREE.Group(); g.position.set(p.x, landY(p.x, p.z), p.z); g.rotation.y = p.ry + Math.PI * 0.85; scene.add(g);
    const H = 13;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = mesh(new THREE.BoxGeometry(0.16, H + 0.2, 0.16), steel, g, a * 1.0, H / 2, b * 1.0); leg.rotation.set(-b * 0.06, 0, a * 0.06); }
    for (let y = 2.4; y < H; y += 3) { const w = 2.2 * (1 - y / H * 0.72); for (const k of [-1, 1]) { mesh(new THREE.BoxGeometry(w, 0.1, 0.1), steel, g, 0, y, k * w / 2, false); mesh(new THREE.BoxGeometry(0.1, 0.1, w), steel, g, k * w / 2, y, 0, false); } }
    const head = new THREE.Group(); head.position.set(0, H + 0.3, 0); g.add(head);
    const fan = new THREE.Group(); fan.position.z = 0.6; head.add(fan);
    for (let i = 0; i < 16; i++) { const arm = new THREE.Group(); arm.rotation.z = (i / 16) * Math.PI * 2; const bl = mesh(new THREE.BoxGeometry(0.42, 1.45, 0.05), tin, arm, 0, 1.55, 0); bl.rotation.y = 0.45; fan.add(arm); }
    mesh(new THREE.TorusGeometry(1.55, 0.05, 5, 24), steel, fan, 0, 0, 0, false);
    mesh(new THREE.BoxGeometry(0.1, 0.1, 2.6), steel, head, 0, 0, -0.8, false); mesh(new THREE.BoxGeometry(0.07, 1.1, 1.3), tn('#c8413a'), head, 0, 0, -2.4);
    const ph = r() * 6; animate.push((time) => { fan.rotation.z = time * 1.5 + ph; });
  };
  windmill(L - m.run + 260, -34); windmill(L - m.run + 1500, 46); windmill(m.tight + 70, -48); windmill(L + 150, 40);

  // ---- corrugated water tanks and tin sheds
  const corr = repeat(canvas(256, 128, (c) => { c.fillStyle = '#c3cad1'; c.fillRect(0, 0, 256, 128); for (let x = 0; x < 256; x += 8) { c.fillStyle = '#98a2ae'; c.fillRect(x, 0, 3, 128); c.fillStyle = '#e6ebef'; c.fillRect(x + 4, 0, 2, 128); } c.fillStyle = 'rgba(150,90,50,.35)'; for (let i = 0; i < 14; i++) c.fillRect((i * 53) % 256, 90 + (i * 17) % 30, 5, 40); c.fillStyle = '#7f8894'; for (const y of [2, 62, 122]) c.fillRect(0, y, 256, 4); }));
  const tankMat = tn('#ffffff', { map: corr }), roofMat = tn('#a9b2bc');
  const tank = (x: number, z: number, k = 1) => {
    const g = new THREE.Group(); g.position.set(x, landY(x, z), z); g.scale.setScalar(k); scene.add(g);
    mesh(new THREE.CylinderGeometry(3, 3, 3.4, 24), tankMat, g, 0, 1.7, 0); mesh(new THREE.ConeGeometry(3.15, 0.8, 24), roofMat, g, 0, 3.8, 0);
    return g;
  };
  const crashTank = tank(crash.tank.x, crash.tank.z);
  // the one that gets hit has a finely divided wall, so that it can be stove in
  const wall = crashTank.children[0] as THREE.Mesh, lid = crashTank.children[1] as THREE.Mesh;
  { const fine = new THREE.CylinderGeometry(3, 3, 3.4, 120, 30); wall.geometry.dispose(); wall.geometry = fine; for (const h of [...wall.children]) wall.remove(h); inked(wall); }
  const shed = (s: number, lat: number) => {
    const p = at(s, lat), g = new THREE.Group(); g.position.set(p.x, landY(p.x, p.z), p.z); g.rotation.y = p.ry + 0.4; scene.add(g);
    mesh(new THREE.BoxGeometry(7, 3.2, 11), tn('#b9573e'), g, 0, 1.6, 0);
    for (const k of [-1, 1]) { const roof = mesh(new THREE.BoxGeometry(4.3, 0.18, 11.8), roofMat, g, k * 1.85, 3.85, 0); roof.rotation.z = -k * 0.36; }
    mesh(new THREE.BoxGeometry(0.1, 2.4, 3.4), tn('#3a2c2a'), g, 3.52, 1.2, 1.5, false);
    const w = at(s + 12, lat); tank(w.x, w.z, 0.7);
  };
  shed(L - m.run + 520, 30); shed(m.tight - 140, 32); shed(L + 60, -34);

  // ---- the finish: two timber poles, a bed-sheet banner painted by hand, bunting, and a line across the dirt
  const hWide = fenceLat(0) + 0.4;
  { const p = at(0, 0), g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.ry; scene.add(g);
    for (const k of [-1, 1]) mesh(new THREE.CylinderGeometry(0.22, 0.3, 8.4, 8), timber, g, k * hWide, 4.2, 0);
    const paint = canvas(1024, 192, (c) => {
      c.fillStyle = '#f1e9d6'; c.fillRect(0, 0, 1024, 192); c.strokeStyle = 'rgba(90,70,50,.18)'; c.lineWidth = 3; for (let x = 60; x < 1024; x += 90) { c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + 24, 96, x - 6, 192); c.stroke(); }
      c.fillStyle = '#c4352f'; c.font = `italic 700 128px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(512, 84); c.rotate(-0.012); c.fillText('FINISH', 0, 0); c.restore();
      c.fillStyle = '#2b3d62'; c.font = `700 40px ${FONT}`; c.fillText('WATTLE CREEK SPRINT', 512, 168);
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(hWide * 2 - 0.4, (hWide * 2 - 0.4) * 0.1875), tn('#ffffff', { map: paint })); banner.position.set(0, 6.6, 0); banner.rotation.y = Math.PI; g.add(banner);
    const back = banner.clone(); back.rotation.y = 0; back.position.z = 0.02; g.add(back);
    const flags: THREE.Mesh[] = [], tri = new THREE.ConeGeometry(0.22, 0.55, 3).rotateX(Math.PI), cols = ['#c4352f', '#f2a900', '#2a7ad6', '#3a9f5a'];
    for (let i = 0; i <= 26; i++) { const f = new THREE.Mesh(tri, tn(cols[i % 4])); f.position.set(-hWide + (i / 26) * hWide * 2, 8.1 - Math.sin((i / 26) * Math.PI) * 0.5, 0); g.add(f); flags.push(f); }
    animate.push((time) => flags.forEach((f, i) => { f.rotation.x = Math.sin(time * 3 + i * 0.7) * 0.3; }));
  }
  const check = repeat(canvas(128, 32, (c) => { for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 2 ? '#f1e9d6' : '#3a2a26'; c.fillRect(x * 16, y * 16, 16, 16); } }));
  const lineMat = tn('#ffffff', { map: check }); lineMat.polygonOffset = true; lineMat.polygonOffsetFactor = -4; lineMat.polygonOffsetUnits = -8;
  scene.add(ribbon(-1.2, 1.2, (_s, i) => [t.core - i * t.core * 2, 0.03], lineMat, 0.6));

  // ---- the locals: a few utes pulled up behind the fence near the finish, and people watching
  const ute = (s: number, lat: number, col: string, turn: number) => {
    const p = at(s, lat), g = new THREE.Group(); g.position.set(p.x, landY(p.x, p.z), p.z); g.rotation.y = p.ry + turn; scene.add(g);
    const body = tn(col), dark = tn('#2a2a33');
    mesh(new THREE.BoxGeometry(2, 0.62, 4.6), body, g, 0, 0.85, 0); mesh(new THREE.BoxGeometry(1.86, 0.72, 1.55), body, g, 0, 1.5, 0.35); mesh(new THREE.BoxGeometry(1.9, 0.42, 1.2), tn('#8fb6d8'), g, 0, 1.56, 0.45);
    for (const k of [-1, 1]) mesh(new THREE.BoxGeometry(0.12, 0.34, 1.9), body, g, k * 0.94, 1.33, -1.3);
    for (const x of [-1, 1]) for (const z of [-1.5, 1.5]) mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 14).rotateZ(Math.PI / 2), dark, g, x, 0.46, z);
  };
  ute(L - 22, hWide + 5, '#c9ced6', 0.3); ute(L - 34, hWide + 6, '#2f6f9a', -0.2); ute(14, -(hWide + 6), '#b5432f', 2.7); ute(30, -(hWide + 5.5), '#e2b84a', 3.3); ute(L - m.run + 30, -(hWide + 5), '#5a7a4e', 0.2);
  const people: { g: THREE.Group; arm: THREE.Group; ph: number }[] = [];
  const shirts = ['#c4352f', '#2a7ad6', '#3a9f5a', '#e8e4dc', '#d8a52f', '#6c4fa0', '#4a4e58'], skins = ['#e0ac84', '#c68a62', '#8d5a3b', '#f0c6a0'], hats = ['#6a4630', '#b7a47a', '#2b3d62', '#c4352f'];
  const person = (s: number, lat: number) => {
    const p = at(s, lat), g = new THREE.Group(); g.position.set(p.x, landY(p.x, p.z), p.z); g.rotation.y = Math.atan2(-Math.sign(lat) * Math.cos(p.ry), Math.sign(lat) * Math.sin(p.ry)); scene.add(g); // facing the road
    const shirt = tn(shirts[(r() * shirts.length) | 0]), skin = tn(skins[(r() * skins.length) | 0]);
    for (const k of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.1, 0.62, 3, 8), tn('#3a4a66'), g, k * 0.13, 0.42, 0);
    mesh(new THREE.CapsuleGeometry(0.24, 0.42, 4, 10), shirt, g, 0, 1.14, 0); mesh(new THREE.SphereGeometry(0.19, 12, 10), skin, g, 0, 1.68, 0);
    const hat = tn(hats[(r() * hats.length) | 0]); mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 14), hat, g, 0, 1.82, 0); mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.15, 12), hat, g, 0, 1.9, 0);
    const still = new THREE.Group(); still.position.set(-0.3, 1.36, 0); still.rotation.z = -0.14; g.add(still); mesh(new THREE.CapsuleGeometry(0.075, 0.5, 3, 8), shirt, still, 0, -0.3, 0);
    const arm = new THREE.Group(); arm.position.set(0.3, 1.36, 0); g.add(arm); mesh(new THREE.CapsuleGeometry(0.075, 0.5, 3, 8), shirt, arm, 0, -0.3, 0);
    people.push({ g, arm, ph: r() * 6 });
  };
  for (const [s, side, n] of [[L - 26, 1, 5], [L - 6, -1, 4], [10, 1, 4], [L - m.run + 40, -1, 3], [m.tight + 30, -1, 3]] as const) for (let i = 0; i < n; i++) person(s + i * 1.5 + r(), side * (fenceLat(s) + 0.9 + r() * 1.6));
  animate.push((time) => { for (const p of people) p.arm.rotation.z = Math.sin(time * 1.3 + p.ph) > 0.55 ? 2.4 + Math.sin(time * 9 + p.ph) * 0.35 : 0.14; });

  // ---- the crash: the fence flies apart and the tank is knocked and leaks
  const flying: { o: THREE.Mesh; vx: number; vy: number; vz: number; wx: number; wz: number }[] = [];
  let broken = -1;
  let holed = false;
  return {
    update(time: number) { for (const f of animate) f(time, 0); },
    /** the wall is stove in and torn open at height `y` (world), on the side facing (nx, nz). Returns where the hole is. */
    pierce(y: number, nx: number, nz: number) {
      const R = 3, a0 = Math.atan2(nx, nz), hy = y - crashTank.position.y - 1.7; // height in the wall's own frame
      const depth = (ang: number, h: number) => { const d = Math.hypot(wrap(ang - a0) * R, (h - hy) * 1.15); return d < 1.9 ? 0.55 * Math.pow(1 - d / 1.9, 1.4) * (1 + 0.28 * Math.sin(ang * 31 + h * 9) * Math.sin(h * 17 - ang * 13)) : 0; };
      const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
      if (!holed) for (const o of [wall, ...wall.children] as THREE.Mesh[]) {
        const g = o.geometry, pos = g.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), h = pos.getY(i), z = pos.getZ(i), rad = Math.hypot(x, z); if (rad < 2.5) continue; // the lid and floor caps stay
          const k = (rad - depth(Math.atan2(x, z), h)) / rad; pos.setXYZ(i, x * k, h, z * k);
        }
        pos.needsUpdate = true; if (o === wall) g.computeVertexNormals(); g.computeBoundingSphere();
      }
      // the torn hole: a dark ragged patch that lies on the dented wall, with the torn metal curled back round it
      const at = (rho: number, a: number, lift: number) => { const ang = a0 + (rho * Math.cos(a)) / R, h = hy + rho * Math.sin(a), k = R - depth(ang, h) + lift; return [Math.sin(ang) * k, h + 1.7, Math.cos(ang) * k]; };
      if (!holed) {
        const dark: number[] = [], torn: number[] = [], K = 17, rim = Array.from({ length: K }, (_, i) => 0.5 + 0.28 * ((i * 7) % 5) / 4);
        for (let i = 0; i < K; i++) {
          const a = (i / K) * 6.283, b = ((i + 1) / K) * 6.283, ra = rim[i], rb = rim[(i + 1) % K];
          for (let j = 0; j < 4; j++) { const u = j / 4, v = (j + 1) / 4; dark.push(...at(ra * u, a, 0.03), ...at(ra * v, a, 0.03), ...at(rb * v, b, 0.03), ...at(ra * u, a, 0.03), ...at(rb * v, b, 0.03), ...at(rb * u, b, 0.03)); }
          torn.push(...at(ra * 0.92, a, 0.05), ...at(ra * (1.45 + 0.25 * (i % 3)), (a + b) / 2, 0.16 + 0.12 * (i % 2)), ...at(rb * 0.92, b, 0.05));
        }
        for (const [list, mat] of [[dark, new THREE.MeshBasicMaterial({ color: '#1c2630', side: THREE.DoubleSide })], [torn, tn('#e4e9ee', { side: THREE.DoubleSide })]] as const) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list as number[], 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((list as number[]).length / 3 * 2), 2)); const m = new THREE.Mesh(g, mat); crashTank.add(m);
        }
        lid.rotation.set(0.035 * Math.cos(a0), 0, -0.035 * Math.sin(a0)); lid.position.y += 0.03;
      }
      holed = true;
      const h = at(0, 0, 0); return { x: crashTank.position.x + h[0], y: crashTank.position.y + h[1], z: crashTank.position.z + h[2] };
    },
    /** the rival arrives: pieces of fence go flying along their line */
    smash() {
      if (broken >= 0) return; broken = 0; for (const w of gapWires) w.visible = false;
      for (const o of loose) {
        const d = Math.hypot(o.position.x - crash.rest.x, o.position.z - crash.rest.z); if (d > 17) continue;
        flying.push({ o, vx: crash.tx * (6 + r() * 12) + (r() - 0.5) * 8, vy: 4 + r() * 7, vz: crash.tz * (6 + r() * 12) + (r() - 0.5) * 8, wx: r() * 8 - 4, wz: r() * 8 - 4 });
      }
    },
    /** move the debris (dt in simulated seconds) */
    tick(dt: number) {
      if (broken < 0) return; broken += dt;
      for (const f of flying) {
        if (f.o.position.y <= 0.13 && f.vy <= 0) { f.o.rotation.x = Math.PI / 2; f.o.position.y = 0.12; continue; }
        f.vy -= 18 * dt; f.o.position.x += f.vx * dt; f.o.position.y = Math.max(0.12, f.o.position.y + f.vy * dt); f.o.position.z += f.vz * dt; f.o.rotation.x += f.wx * dt; f.o.rotation.z += f.wz * dt;
      }
      crashTank.rotation.z = broken < 1.2 ? Math.sin(broken * 16) * 0.05 * (1 - broken / 1.2) : 0.035;
    },
  };
}
export type BushDressing = ReturnType<typeof dressBush>;
