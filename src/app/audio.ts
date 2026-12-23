/**
 * Synthesised soundscape, built from several simple layers that play together rather than one complex tone:
 *  - powerplants: a train of firing pulses per engine, anywhere from a high, even-firing V6 race engine to a loping big-block V8, set by its stats.
 *    It answers the throttle: lift, brake or lean hard into a corner and it falls away;
 *  - thrusters: a soft V12-like whine and rush from the nozzles that follows road speed, so it barely moves when the throttle does;
 *  - emitters: a soft wob-wob from the hover cushion, quicker on stiff emitters and deeper on soft ones;
 *  - wind: a quiet steady rush, gusts that swell and drop on each side, and now and then a single buffet blowing past;
 *  - road and hits: slide scrub, rough-ground rumble, impacts.
 * High pitches hurt to listen to, so every note is kept low and the sharp end of the whole mix is turned down. Turned down, not cut off: a
 * steep low filter here made everything sound as if it were under water.
 */
import type { EmitterModel, EngineModel } from '../core/models.ts';

export interface DriveSound { speed: number; throttle: number; power: number; load: number; slide: number; rough: number; traffic?: number }
/** How one engine sounds. muscle: 0 = high-revving V6 race engine, 1 = big-block muscle car. spool: how fast the revs answer. whistle: 0..1 turbine note on top. */
export interface EngineVoice { muscle: number; spool: number; whistle: number }
export interface CarSound { engines: EngineVoice[]; /** top speed, m/s */ top: number; /** emitter stiffness and lift */ spring: number; lift: number }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Shove with a low ceiling (and weight) reads as muscle; a light push that keeps going to a high top speed reads as race V6. */
export const engineVoice = (m: EngineModel, whistle = 0): EngineVoice => ({ muscle: clamp01(0.5 + (m.thrust - 12.8) / 4.8 - (m.top - 74) / 16 + (m.mass - 0.025) * 5), spool: m.spool, whistle });
export const carSound = (engines: EngineVoice[], top: number, emitter: EmitterModel): CarSound => ({ engines, top, spring: emitter.spring, lift: emitter.lift });

/** Where the revs sit off the power and flat out, 0..1 of the engine's range. */
const IDLE = 0.14, FULL = 0.88;
/** How much a corner or a slide asks the engines to ease off, 0..1: more the harder you lean, never all at once. */
export const cornerCut = (load: number, slide: number) => clamp01(load * 0.75 + Math.max(0, slide - 0.2) * 0.8);

/** The revs answer the throttle and nothing else (no gearbox, no road speed), kept apart from the sound so it can be checked. */
export function createRevs(spool: number) {
  let rpm = IDLE, eased = 0;
  return (throttle: number, cut: number, dt: number) => {
    eased += (cut - eased) * (1 - Math.exp(-dt * (cut > eased ? 1.8 : 4))); // a corner is felt as a gradual lift, so a tap on the stick hardly shows
    const want = IDLE + (FULL - IDLE) * clamp01(throttle) * (1 - 0.3 * eased);
    rpm += (want - rpm) * (1 - Math.exp(-dt * (want > rpm ? 5.5 * spool : 2.4))); // quick to rise if the engine spools quickly, slower to die away
    return rpm;
  };
}

/** Firing frequency, Hz, at a point in the rev range: the note you hear from a powerplant. */
export const firing = (muscleKind: boolean, rpm: number) => (muscleKind ? 55 + 200 * rpm : 40 + 225 * rpm);
/** The thruster's note, Hz: speed as a share of flat out; `bright` is the maker's voice. */
export const thrusterNote = (fast: number, bright: number) => (105 + 165 * fast ** 0.9) * (1 + bright * 0.1);
/** The sharp end: above `SHELF` Hz the whole mix is held back by `SOFTEN` dB, with an extra dip where the ear is tenderest. */
const SHELF = 2600, SOFTEN = -9;
const REF = { muscle: 100, pull: 100, v6: 200 };
/** How far a big block has gone from its lumpy idle to pulling, 0..1. Left in at full power, the lope reads as idling. */
export const pulling = (rpm: number) => { const t = clamp01((rpm - 0.2) / 0.4); return t * t * (3 - 2 * t); };

/** A looped run of exhaust pulses at a reference firing rate; playing it faster or slower is the revs. */
function pulseLoop(ctx: BaseAudioContext, kind: keyof typeof REF) {
  const big = kind !== 'v6', sr = ctx.sampleRate, f = REF[kind], per = big ? 8 : 6, cycles = big ? 16 : 34;
  const step = sr / f, n = Math.round(step * per * cycles), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let seed = kind === 'v6' ? 23 : 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // a cross-plane V8 fires unevenly from side to side (the lumpy burble); a V6 is even and busy
  const weight = kind === 'muscle' ? [1, 0.5, 0.92, 0.42, 0.7, 1, 0.38, 0.62] : kind === 'pull' ? [1, 0.84, 0.96, 0.8, 0.9, 1, 0.78, 0.88] : [1, 0.72, 0.92, 0.76, 0.96, 0.68];
  const late = kind === 'muscle' ? [0, 0.1, -0.04, 0.12, 0, 0.06, -0.08, 0.09] : kind === 'pull' ? [0, 0.025, -0.01, 0.03, 0, 0.015, -0.02, 0.022] : [0, 0, 0, 0, 0, 0];
  const tones = kind === 'muscle' ? [[68, 1, 0.015], [132, 0.6, 0.01], [255, 0.3, 0.005], [540, 0.14, 0.0025]] : kind === 'pull' ? [[92, 1.1, 0.01], [178, 0.9, 0.0065], [350, 0.5, 0.004], [720, 0.22, 0.002]] : [[205, 1, 0.0075], [410, 0.55, 0.0045], [620, 0.3, 0.003], [1040, 0.14, 0.0016]];
  for (let k = 0; k < per * cycles; k++) {
    const at = Math.round((k + late[k % per] + (r() - 0.5) * (big ? 0.025 : 0.016)) * step), a = weight[k % per] * (0.91 + 0.18 * r()), grit = big ? 0.85 : 0.6;
    const len = Math.round(sr * (kind === 'muscle' ? 0.045 : kind === 'pull' ? 0.03 : 0.016)); let soft = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr; let v = 0;
      for (const [hz, amp, decay] of tones) v += amp * Math.sin(6.2832 * hz * t) * Math.exp(-t / decay);
      soft += ((r() * 2 - 1) - soft) * 0.55; v += soft * grit * Math.exp(-t / 0.003);
      d[(((at + i) % n) + n) % n] += v * a * Math.min(1, i / (sr * 0.0006)); // wraps round, so the loop has no seam
    }
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] *= 0.9 / peak;
  return buf;
}

/** `context` is only passed when the sound is being rendered to a file to be listened to or measured. */
export function createAudio(car: CarSound, context?: BaseAudioContext) {
  let ctx: BaseAudioContext;
  try { ctx = context ?? new AudioContext(); } catch { return null; }
  const live = ctx as AudioContext; // suspend, resume and close only exist on the real one
  const out = ctx.createGain(); out.gain.value = 0.5;
  const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -14; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.25; limiter.connect(ctx.destination); // heavy impacts hit hard without clipping
  const tender = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), top = ctx.createBiquadFilter(); tender.type = 'peaking'; tender.frequency.value = 3200; tender.Q.value = 0.9; tender.gain.value = -5; shelf.type = 'highshelf'; shelf.frequency.value = SHELF; shelf.gain.value = SOFTEN; top.type = 'lowpass'; top.frequency.value = 7000; top.Q.value = 0.5;
  out.connect(tender); tender.connect(shelf); shelf.connect(top); top.connect(limiter);
  const gain = (v = 0, to: AudioNode = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const engine = ctx.createGain(); engine.connect(out); // everything that runs all the time goes through here, so it can be hushed while one-off sounds carry on
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
  let last = 0; for (let i = 0; i < d.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last * 1.6; } // slightly soft noise: no harsh hiss
  const air = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate), ad = air.getChannelData(0);
  { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < ad.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; ad[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; } } // pink: the soft, deep-weighted noise of moving air
  const loop = (type: BiquadFilterType, freq: number, q: number, buffer = noise, to: AudioNode = engine, offset = 0) => {
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = gain(0, to); src.connect(f); f.connect(g); src.start(0, offset); return { f, g };
  };
  const pan = (x: number) => { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(engine); return p; };
  const osc = (type: OscillatorType, freq: number, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(to); o.start(); return o; };
  const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---- engines: each one is its own voice, a touch out of tune with its neighbour, a little to its own side
  const buffers: Partial<Record<keyof typeof REF, AudioBuffer>> = {};
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(2.4 * (i / 511.5 - 1)) / Math.tanh(2.4); // a gentle overdrive for growl
  const v12 = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.6, 0.4, 0.22, 0.12, 0.06]));
  const units = car.engines.map((e, i) => {
    const bus = gain(0, pan(car.engines.length > 1 ? (i ? 0.28 : -0.28) : 0));
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 650 - 530 * e.muscle; body.Q.value = 1.1; body.gain.value = 5 + 2 * e.muscle; body.connect(bus);
    const presence = ctx.createBiquadFilter(); presence.type = 'highshelf'; presence.frequency.value = 750; presence.gain.value = 9; presence.connect(body); // the bite of the exhaust: clarity without a higher note
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1400; tone.Q.value = 0.6; tone.connect(presence);
    const drive = ctx.createWaveShaper(); drive.curve = curve; drive.connect(tone);
    const mix = smooth(e.muscle, 0.3, 0.7); // mostly one kind or the other: a half-and-half sounds like two engines fighting
    const kinds = ([['muscle', mix], ['pull', mix], ['v6', 1 - mix]] as const).filter(([, w]) => w > 0.02).map(([kind, w]) => {
      const src = ctx.createBufferSource(); src.buffer = buffers[kind] ??= pulseLoop(ctx, kind); src.loop = true; const g = gain(kind === 'pull' ? 0 : w * 0.8, drive); src.connect(g); src.start(0, i * 0.37);
      return { kind, src, g, w: w * 0.8 };
    });
    // under the big block: a chest note an octave below the firing
    const subGain = gain(0, bus), sub = osc('sine', 40, subGain);
    const intake = loop('bandpass', 500, 1.4, noise, bus, i * 0.6);
    // the nozzle behind it: two slightly parted voices (the V12 shimmer) with the sharp top taken off, plus a thread of rushing gas
    const jet = gain(0, pan(car.engines.length > 1 ? (i ? 0.45 : -0.45) : 0)), soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1400; soft.Q.value = 0.4; soft.connect(jet);
    const whine = [-6, 7].map((cents) => { const o = ctx.createOscillator(); o.setPeriodicWave(v12); o.detune.value = cents + (i ? 4 : -4); o.frequency.value = 110; o.connect(soft); o.start(); return o; });
    const shimmer = ctx.createOscillator(), depth = ctx.createGain(); shimmer.frequency.value = i ? 6.3 : 5.4; depth.gain.value = 5; shimmer.connect(depth); depth.connect(whine[0].detune); shimmer.start();
    const gas = loop('bandpass', 400, 2.2, noise, jet, i * 0.9 + 0.3);
    return { e, bus, body, tone, kinds, sub, subGain, intake, jet, soft, whine, gas, revs: createRevs(e.spool), tune: i ? 1.011 : 1, flutter: 0, next: 0 };
  });
  const muscle = car.engines.reduce((t, e) => t + e.muscle, 0) / Math.max(1, car.engines.length);

  // ---- emitters: two soft voices, one each side, their wobbles drifting slowly in and out of step
  const wobble = [0, 1].map((i) => {
    const level = gain(0, pan(i ? 0.6 : -0.6)), trem = ctx.createGain(); trem.gain.value = 0.55; trem.connect(level);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.8; f.connect(trem);
    const base = 118 * car.lift * (i ? 1.006 : 1), a = osc('triangle', base, f), bGain = gain(0.45, f), b = osc('sine', base * 1.5, bGain), c = osc('sine', base * 2.01, bGain);
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 3.4 * car.spring * (i ? 1.035 : 1); lfo.start();
    const am = ctx.createGain(); am.gain.value = 0.45; lfo.connect(am); am.connect(trem.gain); const fm = ctx.createGain(); fm.gain.value = 110; lfo.connect(fm); fm.connect(f.frequency); // louder and brighter together: the "wob"
    return { level, lfo, oscs: [[a, 1], [b, 1.5], [c, 2.01]] as const, base, rate: 3.4 * car.spring * (i ? 1.035 : 1) };
  });

  // ---- wind: a quiet bed, two gusting sides, and single buffets going past
  const rush = loop('lowpass', 300, 0.4, air);
  const sides = [-0.75, 0.75].map((x, i) => ({ ...loop('bandpass', 320, 0.9, air, pan(x), 1.3 + i * 1.9), level: 0.5, next: 0 }));
  let passAt = 1.5;
  function buffet(now: number, strength: number) {
    const src = ctx.createBufferSource(); src.buffer = air; const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), dur = 0.55 + Math.random() * 0.7, from = Math.random() < 0.5 ? -1 : 1, top = 450 + Math.random() * 550;
    f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(top, now); f.frequency.exponentialRampToValueAtTime(top * 0.42, now + dur);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(strength, now + dur * 0.38); g.gain.linearRampToValueAtTime(0, now + dur);
    p.pan.setValueAtTime(from * 0.9, now); p.pan.linearRampToValueAtTime(-from * 0.5, now + dur);
    src.connect(f); f.connect(g); g.connect(p); p.connect(engine); src.start(now, Math.random() * 3); src.stop(now + dur + 0.05);
  }

  const hiss = loop('bandpass', 950, 0.6), rumble = loop('lowpass', 140, 0.7);
  let muted = false, held = false, then = ctx.currentTime, lifted = 0, popAt = 0, was = 0;

  return {
    drive({ speed, throttle, power, load, slide, rough, traffic = 0 }: DriveSound) {
      const now = ctx.currentTime, dt = Math.min(0.1, Math.max(0, now - then));
      then = now;
      const cut = cornerCut(load, slide);
      const fast = clamp01(speed / Math.max(1, car.top)); // road speed as a share of flat out: all the thrusters listen to
      let revved = 0;
      for (const u of units) {
        const rpm = u.revs(throttle, cut, dt), on = clamp01((rpm - IDLE) / (FULL - IDLE)); revved += rpm / units.length; // how hard it is working: the same easing as the revs
        if (now >= u.next) { u.next = now + 0.09 + Math.random() * 0.16; u.flutter = Math.random() * 2 - 1; } // held flat out it still never sits perfectly still
        const m = u.e.muscle;
        const go = pulling(rpm);
        for (const k of u.kinds) {
          k.src.playbackRate.setTargetAtTime((firing(k.kind !== 'v6', rpm) / REF[k.kind]) * u.tune * (1 + u.flutter * 0.012), now, 0.05);
          if (k.kind !== 'v6') k.g.gain.setTargetAtTime(k.w * (k.kind === 'pull' ? go : 1 - go), now, 0.08);
        }
        u.body.frequency.setTargetAtTime(650 - 530 * m + 100 * m * rpm, now, 0.08); // the exhaust's thump climbs with the revs
        u.tone.frequency.setTargetAtTime(1100 + on * (3000 - 900 * m) + rpm * (1100 - 400 * m), now, 0.06);
        u.bus.gain.setTargetAtTime((0.029 + 0.048 * on + 0.022 * rpm) * (1.05 + 0.1 * m) * (1 - 0.22 * m * go) * (1 + u.flutter * 0.04) / Math.sqrt(units.length), now, 0.07);
        u.sub.frequency.setTargetAtTime(Math.max(28, firing(true, rpm) / 2), now, 0.05);
        u.subGain.gain.setTargetAtTime(m * m * (0.25 + 0.35 * on) * (1 - 0.2 * go), now, 0.08); // the deep note eases a little as it pulls
        u.intake.f.frequency.setTargetAtTime(firing(m > 0.5, rpm) * (m > 0.5 ? 3 : 2), now, 0.05);
        u.intake.g.gain.setTargetAtTime(on * on * rpm * 0.35, now, 0.07);
        // the nozzle: pitch and weight from speed, only brushed by the throttle
        const note = thrusterNote(fast, u.e.whistle) * u.tune;
        for (const o of u.whine) o.frequency.setTargetAtTime(note, now, 0.25);
        u.soft.frequency.setTargetAtTime(1100 + 700 * fast + 200 * u.e.whistle, now, 0.25);
        u.gas.f.frequency.setTargetAtTime(note * 2.02, now, 0.25);
        u.jet.gain.setTargetAtTime((0.042 * fast ** 1.3 * (0.86 + 0.14 * clamp01(throttle)) * (1 - 0.1 * cut)) / Math.sqrt(units.length), now, 0.3);
        u.gas.g.gain.setTargetAtTime(0.55, now, 0.3);
      }
      // a big block lifting off the power crackles and pops on the overrun
      if (was > 0.5 && throttle <= 0.1) lifted = 0.9; was = throttle; lifted = Math.max(0, lifted - dt);
      if (lifted > 0 && muscle > 0.55 && revved > 0.3 && now > popAt) {
        popAt = now + 0.07 + Math.random() * 0.17;
        const s2 = ctx.createBufferSource(); s2.buffer = noise; const f = ctx.createBiquadFilter(), g = gain(0, engine); f.type = 'bandpass'; f.frequency.value = 110 + Math.random() * 170; f.Q.value = 1.8;
        g.gain.setValueAtTime(0.1 * lifted * muscle * Math.random() + 0.012, now); g.gain.exponentialRampToValueAtTime(0.0008, now + 0.07); s2.connect(f); f.connect(g); s2.start(now, Math.random()); s2.stop(now + 0.09);
      }
      // emitters: the cushion's wob quickens with speed and leans harder in a corner or a slide
      const work = clamp01(load * 0.8 + slide);
      for (const w of wobble) {
        w.lfo.frequency.setTargetAtTime(w.rate * (1 + speed * 0.004 + work * 0.35), now, 0.2);
        for (const [o, m] of w.oscs) o.frequency.setTargetAtTime(w.base * m * (1 + speed * 0.0022 + work * 0.05), now, 0.15);
        w.level.gain.setTargetAtTime(0.03 * (1 + 0.35 * work - 0.25 * smooth(speed, 30, 75)), now, 0.15);
      }
      // wind: quiet, and never the same for long
      const s = smooth(speed, 10, 85) ** 1.2;
      rush.f.frequency.setTargetAtTime(350 + speed * 9, now, 0.3); rush.g.gain.setTargetAtTime(s * 0.045, now, 0.3);
      for (const g of sides) {
        if (now >= g.next) { g.next = now + 0.35 + Math.random() * 1.3; g.level = Math.random() ** 2; g.f.frequency.setTargetAtTime(280 + Math.random() * 450 + speed * 2.5 * g.level, now, 0.35); }
        g.g.gain.setTargetAtTime(s * (0.006 + 0.2 * g.level), now, 0.28);
      }
      if (speed > 18 && now >= passAt) { passAt = now + 0.9 + Math.random() * 2.6; buffet(now, s * (0.09 + 0.24 * Math.random())); }
      hiss.g.gain.setTargetAtTime(Math.max(0, slide - 0.2) * 0.16, now, 0.06);     // rear stepping out
      rumble.g.gain.setTargetAtTime(rough * Math.min(1, speed / 30) * 0.32, now, 0.08); // bumps through the cushion
      void traffic; void power;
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
      burst('bandpass', kind === 'wall' ? 950 : 600, 240, 0.9, 0.55 * sc, 0.12 + 0.12 * p);                       // body
      burst('lowpass', 260, 90, 0.7, 0.45 * sc, 0.45 + 0.5 * p);                                                // rumble tail
      if (p > 0.3) for (let i = 0; i < 2 + Math.round(p * 4); i++) burst('bandpass', 1900, 1100, 0.7, (0.2 + 0.15 * Math.random()) * sc, 0.03 + 0.04 * Math.random(), i * (0.012 + 0.02 * Math.random())); // crunch and crackle
      if (p > 0.5 && kind !== 'land') for (const m of [1, 1.51, 2.13]) { const o = ctx.createOscillator(), g = gain(0); o.type = 'triangle'; o.frequency.value = (kind === 'wall' ? 230 : 180) * m * (0.94 + 0.12 * Math.random()); env(g, 0.05 * sc, 0.35 + 0.25 * p); o.connect(g); o.start(t); o.stop(t + 0.7); } // metallic ring
      if (kind === 'wall') burst('bandpass', 850, 360, 1.4, 0.16 * sc, 0.3 + 0.3 * p, 0.03);                      // scrape along the barrier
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
    servo(up: boolean) { const o = ctx.createOscillator(), g = gain(0.05), t = ctx.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(up ? 140 : 230, t); o.frequency.linearRampToValueAtTime(up ? 235 : 135, t + 0.55); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.connect(g); o.start(); o.stop(t + 0.62); },
    /** The control system bleeding speed to regain a car that has stepped out. */
    spin() { const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(), g = gain(0.25), t = ctx.currentTime; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(170, t + 1.3); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4); s.connect(f); f.connect(g); s.start(); s.stop(t + 1.45); },
    setVolume(x: number) { out.gain.setTargetAtTime(x, ctx.currentTime, 0.05); },
    pause(on: boolean) { held = on; void (on || muted ? live.suspend() : live.resume()); },
    setMuted(m: boolean) { muted = m; void (muted || held ? live.suspend() : live.resume()); },
    close() { void live.close(); },
  };
}
