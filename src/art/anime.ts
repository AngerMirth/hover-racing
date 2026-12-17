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
  const hits = [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)), seeds = [0, 0, 0], vars = [0, 0, 0];
  let lastVar = -1;
  const ink = new THREE.Color(INK);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.4) }, uAsp: { value: 1 }, uPx: { value: 1 / 720 }, uT: { value: 0 }, uHit: { value: hits }, uHitSeed: { value: seeds }, uHitVar: { value: vars }, uRev: { value: 0 }, uInk: { value: ink } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform float uAmt; uniform vec2 uC; uniform float uAsp; uniform float uPx; uniform float uT; uniform vec4 uHit[3]; uniform float uHitSeed[3]; uniform float uHitVar[3]; uniform vec3 uInk; uniform float uRev;
      varying vec2 vUv;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec4 over(vec4 d, vec3 c, float a) { float oa = a + d.a * (1.0 - a); vec3 oc = oa > 0.0 ? (c * a + d.rgb * d.a * (1.0 - a)) / oa : vec3(0.0); return vec4(oc, oa); }
      // Radiating tapered lines about the origin of d. Returns (inked edge, white core) coverage. Distances are in screen heights.
      vec2 focus(vec2 d, float N, float seed, float dens, float rClear, float wLo, float wHi, float reach, float rEnd) {
        float r = length(d); if (r > rEnd) return vec2(0.0);
        float x = (atan(d.y, d.x) * 0.15915494 + 0.5) * N, id = floor(x), f = fract(x) - 0.5;
        float hold = floor(h21(vec2(id, 9.0 + seed)) * 2.0);
        float sd = floor((uT + hold) * 0.5) + seed;
        float k1 = h21(vec2(id, sd)), k2 = h21(vec2(id + 17.0, sd)), k3 = h21(vec2(id + 41.0, sd)), k4 = h21(vec2(id + 73.0, sd));
        if (k1 > dens) return vec2(0.0);
        float r0 = rClear + k2 * reach;
        if (r < r0) return vec2(0.0);
        bool back = uRev > 0.5 && rEnd > 5.0; if (back) { rEnd = r0 + 0.22 + k4 * 0.3; if (r > rEnd) return vec2(0.0); } // looking behind: the lines are thick at the root and pointed outward
        float taper = (rEnd < 5.0 || back) ? (1.0 - smoothstep(r0, rEnd, r)) * smoothstep(r0, r0 + 0.004, r) : smoothstep(r0, r0 + 0.5, r); // bursts are thick at the root and pointed outward, speed lines the other way round
        float hw = mix(wLo, wHi, k3) * taper / (6.2831853 * r / N); // wLo..wHi are half-widths in screen heights, so lines never swell with distance from the centre
        float aa = N * 0.15915494 * uPx / max(r, 0.05);
        float vis = smoothstep(0.0, aa * 2.0, hw);
        float dist = abs(f - (k4 - 0.5) * 0.3);
        float core = (1.0 - smoothstep(hw - aa, hw + aa * 0.5, dist)) * vis;
        float edge = (1.0 - smoothstep(hw + aa * 1.6 - aa, hw + aa * 1.6 + aa * 0.5, dist)) * vis;
        return vec2(edge, core);
      }
      vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
      float valley(float i, float seed) { return mix(0.34, 0.6, h21(vec2(i + 31.0, seed))); }
      // An irregular jagged star: every spike has its own length and its own lean, so it never reads as a flower. Negative inside.
      float starD(vec2 d, float R, float seed, float N) {
        float r = length(d), x = (atan(d.y, d.x) * 0.15915494 + 0.5) * N, id = floor(x), f = fract(x);
        float tip = mix(0.5, 2.1, h21(vec2(id, seed))), pos = mix(0.2, 0.8, h21(vec2(id + 9.0, seed)));
        float v0 = valley(id, seed), v1 = valley(mod(id + 1.0, N), seed);
        float rad = f < pos ? mix(v0, tip, f / pos) : mix(tip, v1, (f - pos) / (1.0 - pos));
        return r - R * rad;
      }
      float glintD(vec2 d, float R) { vec2 a = sqrt(abs(d) / R); return (a.x + a.y - 1.0) * R * 0.9; }
      float ringD(vec2 d, float R) { return abs(length(d) - R * 0.85) - R * 0.14; }
      void main() {
        vec2 p = vec2(vUv.x * uAsp, vUv.y), d = p - vec2(uC.x * uAsp, uC.y);
        vec4 col = vec4(0.0);
        if (uAmt > 0.01) {
          float dens = mix(0.0, 0.55, uAmt), clear = mix(0.6, 0.22, uAmt);
          vec2 a = focus(d, 52.0, 0.0, dens, clear, 0.003, 0.011, 0.28, 99.0), b = focus(d, 150.0, 31.0, dens * 0.85, clear + 0.06, 0.0015, 0.004, 0.32, 99.0);
          vec2 s = max(a, b);
          col = over(col, uInk, s.x * 0.92); col = over(col, vec3(1.0), s.y * 0.92);
        }
        for (int i = 0; i < 3; i++) {
          vec4 h = uHit[i]; if (h.z < 0.0) continue;
          float st = floor(h.z * 12.0); if (st > 4.0) continue;
          float vr = uHitVar[i] + 0.01, shape = floor(vr / 3.0), pal = floor(mod(vr, 3.0)), sd = uHitSeed[i];
          vec2 hd0 = p - vec2(h.x * uAsp, h.y), hd = rot(hd0, sd * 2.399);
          float sc = st < 0.5 ? 0.45 : st < 1.5 ? 1.0 : st < 2.5 ? 1.15 : st < 3.5 ? 1.05 : 0.7;
          float R = (0.02 + 0.045 * h.w) * sc * mix(0.85, 1.2, h21(vec2(sd, 2.0)));
          bool burstOnly = shape > 2.5;
          if (st < 3.5) { vec2 fl = focus(hd0, burstOnly ? 22.0 : 30.0, sd * 3.0, burstOnly ? 0.95 : 0.6, R * 1.25, 0.0016, burstOnly ? 0.007 : 0.0045, R * 0.8, R * (burstOnly ? 3.5 : 3.0)); col = over(col, uInk, fl.x * 0.95); col = over(col, vec3(1.0), fl.y * 0.95); }
          float dB, dA;
          if (shape < 0.5) { dB = starD(hd, R * 0.75, sd, 13.0); dA = starD(hd, R * 0.3, sd + 4.0, 7.0); }
          else if (shape < 1.5) { dB = ringD(hd, R * 1.15); dA = length(hd) - R * 0.38; }
          else if (shape < 2.5) { dB = glintD(hd, R * 1.6); dA = glintD(rot(hd, 0.7853982), R * 0.75); }
          else { dB = length(hd) - R * 0.42; dA = length(hd) - R * 0.2; }
          vec3 acc = pal < 0.5 ? vec3(1.0, 0.82, 0.22) : pal < 1.5 ? vec3(0.3, 0.86, 1.0) : vec3(1.0, 0.36, 0.26);
          vec3 body = shape < 0.5 ? acc : vec3(1.0), core = shape < 0.5 ? vec3(1.0) : acc; // the jagged burst is coloured with a white core, the others white with a coloured centre
          vec3 fillA = st < 0.5 ? uInk : body, fillB = st < 0.5 ? vec3(1.0) : core;
          float px = uPx * 1.5;
          col = over(col, uInk, 1.0 - smoothstep(0.0, px, dB - 0.006));
          col = over(col, fillA, 1.0 - smoothstep(-px, 0.0, dB));
          col = over(col, uInk, 1.0 - smoothstep(0.0, px, dA - 0.003));
          col = over(col, fillB, 1.0 - smoothstep(-px, 0.0, dA));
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
    hit(sx: number, sy: number, sz: number, age = 0, variant?: number) { const h = hits[slot]; seeds[slot] = Math.random() * 90 + 1; let v = Math.floor(Math.random() * 12); if (v === lastVar) v = (v + 5) % 12; if (variant !== undefined) v = variant; vars[slot] = lastVar = v; // 12 looks: four shapes (jagged star, shock ring, glint, bare burst) x three colourways
       h.set(sx, sy, age, Math.min(1, Math.max(0.15, sz))); slot = (slot + 1) % 3; },
    active() { return hits.some((h) => h.z >= 0); },
    /** Draw the overlay. amount: speed-line strength 0..1; (cx, cy): the car's place on screen, 0..1. */
    render(amount: number, cx: number, cy: number, back = false) {
      if (amount < 0.03 && !hits.some((h) => h.z >= 0)) return;
      renderer.getDrawingBufferSize(size);
      const u = mat.uniforms; u.uRev.value = back ? 1 : 0; u.uAmt.value = amount; u.uC.value.set(cx, cy); u.uAsp.value = size.x / size.y; u.uPx.value = 1 / size.y; u.uT.value = Math.floor(clockT * 12);
      const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(pass, cam); renderer.autoClear = ac;
    },
    dispose() { mat.dispose(); quad.geometry.dispose(); },
  };
}
