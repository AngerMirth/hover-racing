/**
 * Small synthesised soundscape. The engine note rises quickly then flattens, so it never becomes a shriek;
 * above about 200 km/h the engine eases back and wind takes over. Warnings (rear hiss, bump rumble) are separate voices.
 */
export interface DriveSound { speed: number; throttle: number; slide: number; rough: number }

export function createAudio() {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return null; }
  const out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type: BiquadFilterType, freq: number, q: number, level: number) => {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = gain(level); src.connect(f); f.connect(g); src.start(); return { f, g };
  };

  // engine: a few soft layers, a slow vibrato so the note is never perfectly steady
  const engineGain = gain(), low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 400; low.Q.value = 0.4; low.connect(engineGain);
  const lfo = ctx.createOscillator(), lfoDepth = ctx.createGain(); lfo.frequency.value = 5.2; lfoDepth.gain.value = 14; lfo.connect(lfoDepth); lfo.start();
  const layers: [OscillatorType, number, number][] = [['sawtooth', 1, 0.5], ['sawtooth', 1.011, 0.4], ['triangle', 0.5, 0.9], ['sine', 2, 0.18]];
  const oscs = layers.map(([type, m, level]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = level; o.connect(g); g.connect(low); lfoDepth.connect(o.detune); o.start(); return { o, m }; });
  const wind = loop('bandpass', 400, 0.6, 0), hiss = loop('highpass', 2600, 0.5, 0), rumble = loop('lowpass', 140, 0.7, 0);
  let muted = false, held = false, volume = 0.5;
  const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  return {
    drive({ speed, throttle, slide, rough }: DriveSound) {
      const now = ctx.currentTime, th = Math.max(0, throttle), f = 52 + 130 * (1 - Math.exp(-speed / 38)) + th * 9;
      for (const { o, m } of oscs) o.frequency.setTargetAtTime(f * m, now, 0.09);
      low.frequency.setTargetAtTime(Math.min(900, 300 + speed * 7 + th * 180), now, 0.1);
      engineGain.gain.setTargetAtTime((0.075 + Math.abs(throttle) * 0.05) * (1 - 0.6 * smooth(speed, 50, 80)), now, 0.1);
      wind.f.frequency.setTargetAtTime(300 + speed * 28, now, 0.1); wind.g.gain.setTargetAtTime(Math.min(1, speed / 75) ** 2 * 0.32, now, 0.1);
      hiss.g.gain.setTargetAtTime(Math.max(0, slide - 0.15) * 0.22, now, 0.06);    // rear stepping out
      rumble.g.gain.setTargetAtTime(rough * Math.min(1, speed / 30) * 0.4, now, 0.08); // bumps through the cushion
    },
    thud(power: number) { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const g = gain(Math.min(1, 0.25 + power * 0.05)); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28); s.connect(f); f.connect(g); s.start(); s.stop(ctx.currentTime + 0.3); },
    beep(freq: number) { const o = ctx.createOscillator(), g = gain(0.18); o.frequency.value = freq; o.connect(g); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); o.start(); o.stop(ctx.currentTime + 0.36); },
    /** Emitters moving to a new height. */
    servo(up: boolean) { const o = ctx.createOscillator(), g = gain(0.06), t = ctx.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(up ? 260 : 420, t); o.frequency.linearRampToValueAtTime(up ? 430 : 250, t + 0.55); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); o.start(); o.stop(t + 0.62); },
    /** The control system bleeding speed to catch a spin. */
    spin() { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(), g = gain(0.3), t = ctx.currentTime; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(300, t + 1.3); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4); s.connect(f); f.connect(g); s.start(); s.stop(t + 1.45); },
    setVolume(v: number) { volume = v; out.gain.setTargetAtTime(volume, ctx.currentTime, 0.05); },
    pause(v: boolean) { held = v; void (v || muted ? ctx.suspend() : ctx.resume()); },
    toggleMute() { muted = !muted; void (muted || held ? ctx.suspend() : ctx.resume()); return muted; },
    close() { void ctx.close(); },
  };
}
