/**
 * Synthesised soundscape. The engine blends three influences: an F1-style rasp, a sci-fi hover whine and a jet roar.
 * Engine makers will have their own balance of the three (`voice`): Lance leans F1 + hovercar + fighter jet (sharper, higher,
 * a turbine whistle); Cyclone leans F1 + hovercar + heavy airlifter (lower, rounder, more rushing fan).
 * Pitch follows engine power rather than speed, and dips and ripples when the control system trims thrust in corners.
 */
export interface DriveSound { speed: number; throttle: number; power: number; load: number; slide: number; rough: number; traffic?: number }
/** 0 = all Cyclone, 1 = all Lance. */
export type Voice = number;

export function createAudio(voice: Voice = 0) {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return null; }
  const out = ctx.createGain(); out.gain.value = 0.5;
  const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.25; out.connect(limiter); limiter.connect(ctx.destination); // heavy impacts hit hard without clipping
  const gain = (v = 0, to: AudioNode = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const engine = ctx.createGain(); engine.connect(out); // everything that runs all the time goes through here, so it can be hushed while one-off sounds carry on
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last * 1.6; } // slightly soft noise: no harsh hiss
  const loop = (type: BiquadFilterType, freq: number, q: number) => {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = gain(0, engine); src.connect(f); f.connect(g); src.start(); return { f, g };
  };
  const v = Math.max(0, Math.min(1, voice)), mix = (a: number, b: number) => a + (b - a) * v;

  // F1 rasp: two slightly detuned saws through a soft low-pass, with a slow vibrato so the note is never perfectly steady
  const raspGain = gain(0, engine), rasp = ctx.createBiquadFilter(); rasp.type = 'lowpass'; rasp.frequency.value = 420; rasp.Q.value = 0.5; rasp.connect(raspGain);
  const lfo = ctx.createOscillator(), lfoDepth = ctx.createGain(); lfo.frequency.value = 4.6; lfoDepth.gain.value = 11; lfo.connect(lfoDepth); lfo.start();
  const saws = [1, 1.009, 0.5].map((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i === 2 ? 'triangle' : 'sawtooth'; g.gain.value = i === 2 ? 0.8 : 0.5; o.connect(g); g.connect(rasp); lfoDepth.connect(o.detune); o.start(); return { o, m }; });
  // hover whine: two smooth sines, a wobble on the upper one
  const whineGain = gain(0, engine), whines = [2, 3.01].map((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; g.gain.value = i ? 0.35 : 1; o.connect(g); g.connect(whineGain); o.start(); return { o, m }; });
  const wob = ctx.createOscillator(), wobDepth = ctx.createGain(); wob.frequency.value = 0.37; wobDepth.gain.value = 22; wob.connect(wobDepth); wobDepth.connect(whines[1].o.detune); wob.start();
  // jet: a soft turbine tone plus a band of rushing air (the "roar")
  const turbGain = gain(0, engine), turb = ctx.createOscillator(); turb.type = 'triangle'; turb.connect(turbGain); turb.start();
  const roar = loop('bandpass', 700, 0.7);
  // environment
  const wind = loop('lowpass', 260, 0.3), hiss = loop('highpass', 2400, 0.5), rumble = loop('lowpass', 140, 0.7);
  let muted = false, held = false;
  const smooth = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let phase = 0;

  return {
    drive({ speed, throttle, power, load, slide, rough, traffic = 0 }: DriveSound) {
      const now = ctx.currentTime, p = Math.max(0, power), trim = Math.max(0, load - 0.55); // trim: control system modulating thrust through a corner
      phase += 0.016; const ripple = 1 + Math.sin(phase * 31) * 0.012 * trim + Math.sin(phase * 7.3) * 0.004;
      const f = (mix(50, 58) + 118 * (1 - Math.exp(-speed / 40)) + p * 11 - trim * 9 + slide * 5) * ripple;
      for (const { o, m } of saws) o.frequency.setTargetAtTime(f * m, now, 0.09);
      rasp.frequency.setTargetAtTime(Math.min(1000, 280 + speed * 6 + p * 220 + mix(0, 90)), now, 0.1);
      raspGain.gain.setTargetAtTime((0.055 + p * 0.035) * (1 - 0.65 * smooth(speed, 50, 80)) * (1 - 0.25 * trim), now, 0.1);
      for (const { o, m } of whines) o.frequency.setTargetAtTime(f * m * mix(1.0, 1.25), now, 0.12);
      whineGain.gain.setTargetAtTime((0.018 + p * 0.016) * mix(0.9, 1.2), now, 0.12);
      turb.frequency.setTargetAtTime((mix(300, 520)) + speed * mix(2.2, 3.6) + p * 160 - trim * 50, now, 0.12);
      turbGain.gain.setTargetAtTime((0.004 + p * 0.011 + smooth(speed, 20, 70) * 0.006) * mix(0.6, 1.4), now, 0.12);
      roar.f.frequency.setTargetAtTime(mix(380, 780) + p * 280 + speed * 3, now, 0.12);
      roar.g.gain.setTargetAtTime((0.012 + p * 0.05 + smooth(speed, 25, 75) * 0.025) * mix(1.5, 0.8) * (1 + trim * 0.4), now, 0.12);
      // wind: a low rushing that grows gradually with speed, never shrill
      wind.f.frequency.setTargetAtTime(160 + speed * 5, now, 0.2); wind.g.gain.setTargetAtTime(smooth(speed, 8, 85) ** 1.4 * 0.16, now, 0.2);
      hiss.g.gain.setTargetAtTime(Math.max(0, slide - 0.2) * 0.14, now, 0.06);     // rear stepping out
      rumble.g.gain.setTargetAtTime(rough * Math.min(1, speed / 30) * 0.4, now, 0.08); // bumps through the cushion
      void throttle; void traffic;
    },
    /**
     * Impacts are built in layers so heavy ones feel physical without needing exaggerated physics: a sub-bass thump that drops in pitch,
     * a body of mid noise, a bright crunch with crackle, a metallic ring on heavy hits, and a low rumble tail. Walls add a scrape.
     * `power` is the closing speed (m/s); `level` lets nearby hits that are not the player's be heard quietly.
     */
    impact(kind: 'car' | 'wall' | 'land', power: number, level = 1) {
      const t = ctx.currentTime, p = Math.max(0, Math.min(1.4, power / 14)), sc = level * (0.2 + 0.95 * p);
      const env = (g: GainNode, peak: number, decay: number) => { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay); };
      const burst = (type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, decay: number, delay = 0) => {
        const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(), g = gain(0); f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t + delay); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + delay + decay);
        g.gain.setValueAtTime(peak, t + delay); g.gain.exponentialRampToValueAtTime(0.0008, t + delay + decay); s.connect(f); f.connect(g); s.start(t + delay); s.stop(t + delay + decay + 0.05);
      };
      const sub = ctx.createOscillator(), sg = gain(0); sub.type = 'sine'; sub.frequency.setValueAtTime(70 + 55 * (1 - p), t); sub.frequency.exponentialRampToValueAtTime(34, t + 0.32); env(sg, 0.7 * sc, 0.38); sub.connect(sg); sub.start(t); sub.stop(t + 0.42);
      burst('bandpass', kind === 'wall' ? 1100 : 650, 260, 0.9, 0.55 * sc, 0.12 + 0.12 * p);                       // body
      burst('lowpass', 260, 90, 0.7, 0.45 * sc, 0.45 + 0.5 * p);                                                // rumble tail
      if (p > 0.3) for (let i = 0; i < 2 + Math.round(p * 4); i++) burst('highpass', 2400, 1400, 0.6, (0.2 + 0.15 * Math.random()) * sc, 0.03 + 0.04 * Math.random(), i * (0.012 + 0.02 * Math.random())); // crunch and crackle
      if (p > 0.5 && kind !== 'land') for (const m of [1, 1.51, 2.13]) { const o = ctx.createOscillator(), g = gain(0); o.type = 'triangle'; o.frequency.value = (kind === 'wall' ? 380 : 300) * m * (0.94 + 0.12 * Math.random()); env(g, 0.05 * sc, 0.35 + 0.25 * p); o.connect(g); o.start(t); o.stop(t + 0.7); } // metallic ring
      if (kind === 'wall') burst('bandpass', 2600, 800, 1.4, 0.16 * sc, 0.3 + 0.3 * p, 0.03);                      // scrape along the barrier
    },
    /** quiet the cars and the wind (a moment held still), or bring them back */
    hush(on: boolean) { engine.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, on ? 0.02 : 0.25); },
    /** two soft thumps: a heart going */
    heartbeat() {
      for (const [delay, peak] of [[0, 0.55], [0.17, 0.36]]) {
        const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0); o.type = 'sine'; o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g); o.start(t); o.stop(t + 0.22);
      }
    },
    /** water bursting out under pressure */
    gush() {
      const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(), g = gain(0); f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(900, t + 3);
      g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 4); s.connect(f); f.connect(g); s.start(t); s.stop(t + 4.1);
    },
    beep(freq: number) { const o = ctx.createOscillator(), g = gain(0.16); o.frequency.value = freq; o.connect(g); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35); o.start(); o.stop(ctx.currentTime + 0.36); },
    /** Emitters moving to a new height. */
    servo(up: boolean) { const o = ctx.createOscillator(), g = gain(0.05), t = ctx.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(up ? 260 : 420, t); o.frequency.linearRampToValueAtTime(up ? 430 : 250, t + 0.55); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); o.start(); o.stop(t + 0.62); },
    /** The control system bleeding speed to regain a car that has stepped out. */
    spin() { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(), g = gain(0.25), t = ctx.currentTime; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(260, t + 1.3); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4); s.connect(f); f.connect(g); s.start(); s.stop(t + 1.45); },
    setVolume(x: number) { out.gain.setTargetAtTime(x, ctx.currentTime, 0.05); },
    pause(on: boolean) { held = on; void (on || muted ? ctx.suspend() : ctx.resume()); },
    setMuted(m: boolean) { muted = m; void (muted || held ? ctx.suspend() : ctx.resume()); },
    close() { void ctx.close(); },
  };
}
