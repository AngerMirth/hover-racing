import * as THREE from 'three';

/**
 * A light speed blur for the scenery: after the scene is drawn, the picture is copied and redrawn smeared a little toward a focus point
 * (the car), more toward the edges of the screen and not at all around the car. Pure presentation, driven by speed and acceleration.
 * It costs nothing while the effect is off or the car is slow (no copy, no extra pass).
 */
export function createSpeedBlur(renderer: THREE.WebGLRenderer) {
  let tex: THREE.FramebufferTexture | null = null, tw = 0, th = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: null as THREE.Texture | null }, uAmt: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.4) }, uAsp: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform float uAmt; uniform vec2 uC; uniform float uAsp; varying vec2 vUv;
      void main() {
        vec2 d = vUv - uC; float r = length(vec2(d.x * uAsp, d.y));
        float m = smoothstep(0.14, 0.8, r);
        vec3 acc = texture2D(t, vUv).rgb;
        if (m < 0.002) { gl_FragColor = vec4(acc, 1.0); return; }
        vec2 st = d * (uAmt * m) / 8.0;
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // dithered start, so the steps never show as ghost copies
        for (int i = 1; i <= 8; i++) acc += texture2D(t, vUv - st * (float(i) - n)).rgb;
        gl_FragColor = vec4(acc / 9.0, 1.0);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const pass = new THREE.Scene(); pass.add(quad); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  return {
    /** Draw the scene; if `amount` (0..~0.1, the length of the smear as a share of the distance from the focus) is worth drawing, smear it. cx, cy: focus in 0..1 screen coordinates. */
    render(scene: THREE.Scene, camera: THREE.Camera, amount: number, cx: number, cy: number) {
      renderer.render(scene, camera);
      if (amount < 0.004) return;
      renderer.getDrawingBufferSize(size); const w = Math.round(size.x), h = Math.round(size.y);
      if (!tex || tw !== w || th !== h) { tex?.dispose(); tex = new THREE.FramebufferTexture(w, h); tex.minFilter = tex.magFilter = THREE.LinearFilter; tw = w; th = h; }
      renderer.copyFramebufferToTexture(tex);
      mat.uniforms.t.value = tex; mat.uniforms.uAmt.value = amount; mat.uniforms.uC.value.set(cx, cy); mat.uniforms.uAsp.value = w / h;
      const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(pass, cam); renderer.autoClear = ac;
    },
    dispose() { tex?.dispose(); tex = null; mat.dispose(); quad.geometry.dispose(); },
  };
}
