import * as THREE from 'three';

export type Station = [z: number, halfW: number, top: number, bottom: number, sq?: number];

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Smooth lofted shell along +z. u runs rear->front, v runs around from the belly. */
export function loft(st: Station[], { segs = 48, around = 40, arc = [0, 1] as [number, number], cap = true } = {}) {
  const s = [...st].sort((a, b) => a[0] - b[0]);
  const z0 = s[0][0], z1 = s[s.length - 1][0];
  const at = (z: number) => {
    let i = 0; while (i < s.length - 2 && z > s[i + 1][0]) i++;
    const t = (z - s[i][0]) / (s[i + 1][0] - s[i][0]);
    const p = (k: number) => catmull(s[Math.max(0, i - 1)][k] ?? 2.6, s[i][k] ?? 2.6, s[i + 1][k] ?? 2.6, s[Math.min(s.length - 1, i + 2)][k] ?? 2.6, t);
    const top = p(2), bot = p(3);
    return { w: Math.max(0.001, p(1)), yc: (top + bot) / 2, h: Math.max(0.001, (top - bot) / 2), n: p(4) };
  };
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const z = z0 + ((z1 - z0) * i) / segs, r = at(z);
    for (let j = 0; j <= around; j++) {
      const v = arc[0] + ((arc[1] - arc[0]) * j) / around, th = -Math.PI / 2 + v * Math.PI * 2;
      const c = Math.cos(th), sn = Math.sin(th), e = 2 / r.n;
      pos.push(r.w * Math.sign(c) * Math.abs(c) ** e, r.yc + r.h * Math.sign(sn) * Math.abs(sn) ** e, z);
      uv.push(i / segs, v);
    }
  }
  const row = around + 1;
  for (let i = 0; i < segs; i++) for (let j = 0; j < around; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (cap) for (const end of [0, segs]) {
    const base = pos.length / 3, r = at(end ? z1 : z0);
    pos.push(0, r.yc, end ? z1 : z0); uv.push(end ? 1 : 0, 0);
    for (let j = 0; j <= around; j++) { const k = (end * row + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(end ? 1 : 0, 0); }
    for (let j = 0; j < around; j++) end ? idx.push(base, base + 1 + j, base + 2 + j) : idx.push(base, base + 2 + j, base + 1 + j);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
  }
  g.computeVertexNormals();
  return g;
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
}

/** Flat bevelled plate from an outline. plane 'side' = (z,y), 'flat' = (x,z). */
export function plate(pts: [number, number][], thick: number, plane: 'side' | 'flat' | 'front', m: THREE.Material) {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const bevel = Math.min(thick * 0.35, 0.025);
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -(thick - bevel * 2) / 2);
  if (plane === 'side') g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  if (plane === 'flat') g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  if (plane !== 'front') { // the axis swap mirrors triangles; restore outward winding
    const flat = g.index ? g.toNonIndexed() : g;
    for (const name of ['position', 'uv', 'normal']) {
      const a = flat.getAttribute(name) as THREE.BufferAttribute, n = a.itemSize, arr = a.array as Float32Array;
      for (let t = 0; t < a.count; t += 3) for (let k = 0; k < n; k++) {
        const i = (t + 1) * n + k, j = (t + 2) * n + k, tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
    }
    flat.computeVertexNormals();
    return mesh(flat, m);
  }
  return mesh(g, m);
}

export function tube(points: [number, number, number][], radius: number, m: THREE.Material) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const o = mesh(new THREE.TubeGeometry(c, 20, radius, 6, false), m); o.userData.noOutline = true; return o;
}

export function cyl(r0: number, r1: number, len: number, m: THREE.Material, axis: 'x' | 'y' | 'z' = 'y', open = false) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 24, 1, open);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return mesh(g, m);
}

export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  draw(el.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Deterministic noise so a car looks the same every time it is built. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
