import * as THREE from 'three';
import { INK } from './tokens.ts';

/**
 * The anime look for speed and impacts, drawn as one full-screen overlay after the scene (no copy of the picture, so it is cheap).
 *  - Speed lines: tapered, hard-edged wedges that radiate from the car's place on screen, white with an inked edge so they read on any background.
 *    They are redrawn "on twos" (12 times a second, each line holding for one or two drawings), the way hand-drawn effects are.
 *  - Impacts: a jagged comic starburst at the point of contact that pops in over a few stepped drawings (first drawing inked black with a white star,
 *    the classic impact frame, kept to the burst itself rather than the whole screen), with a ring of focus lines.
 * Pure presentation: nothing here reads or writes the simulation.
 */
export function createAnimeFx(renderer: THREE.WebGLRenderer) {
  const hits = [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)), seeds = [0, 0, 0];
  const ink = new THREE.Color(INK);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.4) }, uAsp: { value: 1 }, uPx: { value: 1 / 720 }, uT: { value: 0 }, uHit: { value: hits }, uHitSeed: { value: seeds }, uInk: { value: ink } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform float uAmt; uniform vec2 uC; uniform float uAsp; uniform float uPx; uniform float uT; uniform vec4 uHit[3]; uniform float uHitSeed[3]; uniform vec3 uInk;
      varying vec2 vUv;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec4 over(vec4 d, vec3 c, float a) { float oa = a + d.a * (1.0 - a); vec3 oc = oa > 0.0 ? (c * a + d.rgb * d.a * (1.0 - a)) / oa : vec3(0.0); return vec4(oc, oa); }
      // Radiating tapered lines about the origin of d. Returns (inked edge, white core) coverage. Distances are in screen heights.
      vec2 focus(vec2 d, float N, float seed, float dens, float rClear, float wLo, float wHi, float reach) {
        float r = length(d);
        float x = (atan(d.y, d.x) * 0.15915494 + 0.5) * N, id = floor(x), f = fract(x) - 0.5;
        float hold = floor(h21(vec2(id, 9.0 + seed)) * 2.0);
        float sd = floor((uT + hold) * 0.5) + seed;
        float k1 = h21(vec2(id, sd)), k2 = h21(vec2(id + 17.0, sd)), k3 = h21(vec2(id + 41.0, sd)), k4 = h21(vec2(id + 73.0, sd));
        if (k1 > dens) return vec2(0.0);
        float r0 = rClear + k2 * reach;
        if (r < r0) return vec2(0.0);
        float hw = mix(wLo, wHi, k3) * smoothstep(r0, r0 + 0.5, r) / (6.2831853 * r / N); // wLo..wHi are half-widths in screen heights, so lines never swell with distance from the centre
        float aa = N * 0.15915494 * uPx / max(r, 0.05);
        float vis = smoothstep(0.0, aa * 2.0, hw);
        float dist = abs(f - (k4 - 0.5) * 0.3);
        float core = (1.0 - smoothstep(hw - aa, hw + aa * 0.5, dist)) * vis;
        float edge = (1.0 - smoothstep(hw + aa * 1.6 - aa, hw + aa * 1.6 + aa * 0.5, dist)) * vis;
        return vec2(edge, core);
      }
      // A jagged starburst of radius R (screen heights): returns signed distance-ish value, negative inside.
      float burst(vec2 d, float R, float seed, float phase) {
        const float NS = 13.0;
        float r = length(d), x = (atan(d.y, d.x) * 0.15915494 + 0.5 + phase) * NS, id = floor(x), f = fract(x);
        float tip = mix(0.8, 1.4, h21(vec2(mod(id, NS), seed)));
        float rad = R * mix(0.36, tip, 1.0 - abs(f - 0.5) * 2.0);
        return r - rad;
      }
      void main() {
        vec2 p = vec2(vUv.x * uAsp, vUv.y), d = p - vec2(uC.x * uAsp, uC.y);
        vec4 col = vec4(0.0);
        if (uAmt > 0.01) {
          float dens = mix(0.0, 0.5, uAmt), clear = mix(0.6, 0.34, uAmt);
          vec2 a = focus(d, 52.0, 0.0, dens, clear, 0.003, 0.011, 0.25), b = focus(d, 150.0, 31.0, dens * 0.85, clear + 0.08, 0.0015, 0.004, 0.3);
          vec2 s = max(a, b);
          col = over(col, uInk, s.x * 0.92); col = over(col, vec3(1.0), s.y * 0.92);
        }
        for (int i = 0; i < 3; i++) {
          vec4 h = uHit[i]; if (h.z < 0.0) continue;
          float st = floor(h.z * 12.0); if (st > 4.0) continue;
          vec2 hd = p - vec2(h.x * uAsp, h.y);
          float sc = st < 0.5 ? 0.45 : st < 1.5 ? 1.0 : st < 2.5 ? 1.2 : st < 3.5 ? 1.08 : 0.7;
          float R = (0.05 + 0.11 * h.w) * sc, sd = uHitSeed[i];
          if (st < 3.5) { vec2 fl = focus(hd, 40.0, sd * 3.0, 0.8, R * 1.25, 0.002, 0.008, 0.18 + 0.2 * h.w); col = over(col, uInk, fl.x * 0.95); col = over(col, vec3(1.0), fl.y * 0.95); }
          float px = uPx * 1.5;
          float dOut = burst(hd, R, sd, 0.0);
          vec3 fillA = st < 0.5 ? uInk : vec3(1.0), fillB = st < 0.5 ? vec3(1.0) : vec3(1.0, 0.82, 0.22);
          col = over(col, uInk, 1.0 - smoothstep(0.0, px, dOut - 0.0075));
          col = over(col, fillA, 1.0 - smoothstep(-px, 0.0, dOut));
          float dIn = burst(hd, R * 0.6, sd + 5.0, 0.5);
          col = over(col, uInk, 1.0 - smoothstep(0.0, px, dIn - 0.003));
          col = over(col, fillB, 1.0 - smoothstep(-px, 0.0, dIn));
        }
        if (col.a < 0.003) discard;
        gl_FragColor = col;
      }`,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const pass = new THREE.Scene(); pass.add(quad); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  let clockT = 0, slot = 0;
  return {
    /** Advance the effect's own clock (not while paused). */
    update(dt: number) {
      clockT += dt;
      for (const h of hits) if (h.z >= 0) { h.z += dt; if (h.z > 0.45) h.z = -1; }
    },
    /** An impact at a screen position (0..1, origin bottom-left); `size` 0..1. */
    hit(sx: number, sy: number, sz: number, age = 0) { const h = hits[slot]; seeds[slot] = Math.random() * 90 + 1; h.set(sx, sy, age, Math.min(1, Math.max(0.15, sz))); slot = (slot + 1) % 3; },
    active() { return hits.some((h) => h.z >= 0); },
    /** Draw the overlay. amount: speed-line strength 0..1; (cx, cy): the car's place on screen, 0..1. */
    render(amount: number, cx: number, cy: number) {
      if (amount < 0.03 && !hits.some((h) => h.z >= 0)) return;
      renderer.getDrawingBufferSize(size);
      const u = mat.uniforms; u.uAmt.value = amount; u.uC.value.set(cx, cy); u.uAsp.value = size.x / size.y; u.uPx.value = 1 / size.y; u.uT.value = Math.floor(clockT * 12);
      const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(pass, cam); renderer.autoClear = ac;
    },
    dispose() { mat.dispose(); quad.geometry.dispose(); },
  };
}
