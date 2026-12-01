/** Small synthesised soundscape: engine drone, wind, impacts and start tones. */
export function createAudio() {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return null; }
  const out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
  const engineGain = gain(), low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 600; low.connect(engineGain);
  const oscs = [1, 1.012, 0.5].map((m) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.connect(low); o.start(); return { o, m }; });
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const wind = ctx.createBufferSource(); wind.buffer = noise; wind.loop = true;
  const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.6; const windGain = gain(); wind.connect(band); band.connect(windGain); wind.start();
  let muted = false, held = false;
  return {
    drive(speed: number, throttle: number) {
      const now = ctx.currentTime, f = 48 + speed * 2.6 + Math.max(0, throttle) * 14;
      for (const { o, m } of oscs) o.frequency.setTargetAtTime(f * m, now, 0.07);
      low.frequency.setTargetAtTime(350 + speed * 22 + Math.max(0, throttle) * 500, now, 0.08);
      engineGain.gain.setTargetAtTime(0.07 + Math.abs(throttle) * 0.07, now, 0.08);
      band.frequency.setTargetAtTime(300 + speed * 28, now, 0.1); windGain.gain.setTargetAtTime(Math.min(1, speed / 75) ** 2 * 0.32, now, 0.1);
    },
    thud(power: number) { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = gain(Math.min(1, 0.25 + power * 0.05)); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28); s.connect(f); f.connect(g); s.start(); s.stop(ctx.currentTime + 0.3); },
    beep(freq: number) { const o = ctx.createOscillator(), g = gain(0.18); o.frequency.value = freq; o.connect(g); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); o.start(); o.stop(ctx.currentTime + 0.36); },
    pause(v: boolean) { held = v; void (v || muted ? ctx.suspend() : ctx.resume()); },
    toggleMute() { muted = !muted; void (muted || held ? ctx.suspend() : ctx.resume()); return muted; },
    close() { void ctx.close(); },
  };
}
