/**
 * Synthesised soundscape, built from several simple layers that play together rather than one complex tone:
 *  - powerplants: a train of firing pulses per engine, anywhere from a high, even-firing V6 race engine to a loping big-block V8, set by its stats.
 *    It answers the throttle: lift, brake or lean hard into a corner and it falls away;
 *  - thrusters: a soft V12-like whine and rush from the nozzles that follows road speed, so it barely moves when the throttle does;
 *  - emitters: a soft wob-wob from the hover cushion, quicker on stiff emitters and deeper on soft ones;
 *  - wind: a quiet steady rush, gusts that swell and drop on each side, and now and then a single buffet blowing past;
 *  - road and hits: slide scrub, rough-ground rumble, impacts;
 *  - the other cars: the nearest few have engines of their own (from the same recordings, a step lower) that pan, bend in pitch as they close and pull
 *    away, and rush past.
 * What makes it feel alive is that it keeps answering the car: the engine strains when it is pulling hard, kicks when you stamp on the
 * throttle, sighs when you lift, runs free in the air, and the cushion groans when it is squashed.
 * High pitches hurt to listen to, so every note is kept low and the sharp end of the whole mix is turned down. Turned down, not cut off: a
 * steep low filter here made everything sound as if it were under water.
 */
import type { EmitterModel, EngineModel } from '../core/models.ts';

import { createAmbience, type Surroundings } from './ambience.ts';
import { createHits, createPitTools, createRecordedAir, createRecordedEngine, createRecordedRival, ownTone, turbineCurve } from './recorded.ts';

export interface DriveSound { /** what is round the car: stands, pit lane, countryside */ world?: Surroundings; /** the car is standing in its box with the crew on it */ pit?: boolean; /** the race is still waiting behind a card: keep quiet */ hold?: boolean; speed: number; throttle: number; power: number; load: number; slide: number; rough: number; traffic?: number; airborne?: boolean; /** cushion squashed, 0..1 */ compression?: number; /** close to the edge of the road, where there are things to echo off, 0..1 */ edge?: number; rivals?: RivalSound[]; /** waiting for the lights: everyone is revving */ grid?: boolean }
/** Another car, as heard from this one. */
export interface RivalSound { id: string; muscle: number; dist: number; /** -1 left, 1 right */ pan: number; /** m/s, positive while the gap is shrinking */ closing: number; /** metres in front, negative behind */ ahead: number; throttle: number; /** road speed as a share of the player's flat out */ fast: number }
/** How many recordings there are to wait for before anything is heard. */
const RECORDINGS = 7;
/** Pitch bend of a passing car: well past what real air does, because the real amount hardly reads. */
export const doppler = (closing: number) => Math.max(0.82, Math.min(1.2, 1 + closing * 0.006));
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
export function createRevs(spool: number, fall = 2.4) {
  let rpm = IDLE, eased = 0;
  return (throttle: number, cut: number, dt: number) => {
    eased += (cut - eased) * (1 - Math.exp(-dt * (cut > eased ? 1.8 : 4))); // a corner is felt as a gradual lift, so a tap on the stick hardly shows
    const want = IDLE + (FULL - IDLE) * clamp01(throttle) * (1 - 0.3 * eased);
    rpm += (want - rpm) * (1 - Math.exp(-dt * (want > rpm ? 5.5 * spool : 2.4))); // quick to rise if the engine spools quickly, slower to die away
    return rpm;
  };
}

/** How much of the rev range a car can use at a share of its top speed: half at a standstill, all of it from 85% of flat out. */
export const revCeiling = (fast: number) => 0.5 + 0.5 * clamp01(fast / 0.85) ** 0.7;
/** The pedal still moves the revs, but only as high as the road speed allows: a pedal held down as the lights go out leaves the climb to come. */
export const capRevs = (revs: number, fast: number) => (revs <= IDLE ? revs : IDLE + (revs - IDLE) * revCeiling(fast));
/** Firing frequency, Hz, at a point in the rev range: the note you hear from a powerplant. */
export const firing = (muscleKind: boolean, rpm: number) => (muscleKind ? 55 + 200 * rpm : 40 + 225 * rpm);
/** The thruster's note, Hz: speed as a share of flat out; `bright` is the maker's voice. */
export const thrusterNote = (fast: number, bright: number) => (105 + 165 * turbineCurve(fast)) * (1 + bright * 0.1);
/** Engine revs when they follow road speed: climbing quickly off the line, so a launch never sounds like idling. */
export const roadRevs = (fast: number) => IDLE + (FULL - IDLE) * clamp01(fast) ** 0.65;
/** The turbine's pitch when it follows the throttle: `spin` 0 (closed) to about 1 (wide open), a little higher the faster the car is going. */
export const spoolNote = (spin: number, fast: number, bright: number) => (85 + 130 * Math.max(0, Math.min(1.1, spin)) + 30 * clamp01(fast)) * (1 + bright * 0.1);
/**
 * The engines' revs when they follow road speed. Standing or barely moving the pedal still revs them (the grid, the launch), and that
 * hands over to the road as the car gathers speed, so a corner taken at pace never sags.
 */
export function launchRevs(free: number, road: number, speed: number) {
  const t = clamp01(speed / 22), ceiling = 0.58 + 0.34 * (1 - t * t * (3 - 2 * t));
  return Math.max(road, Math.min(free, ceiling));
}
/** How far off another car can be heard (m). */
export const EARSHOT = 140;
/** How loud another car is at this distance, 1 right alongside: it falls away gently, so a car well up the road can still be heard. */
export const rivalReach = (dist: number) => { const t = clamp01((EARSHOT - dist) / 40); return (t * t * (3 - 2 * t)) / (1 + (Math.max(0, dist) / 24) ** 1.6); };
/** Each rival's engine is pitched above yours, each a little its own way, so it does not hide inside your own. */
export const ownPitch = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return 1.22 + (h % 9) * 0.035; };
/** How much of your own engine gives way (0..1 of its level) to a car this close while you are on the power. */
export const giveWay = (dist: number, throttle: number) => 0.45 * clamp01(rivalReach(dist) / 0.7) * clamp01(throttle);
/** The sharp end: above `SHELF` Hz the whole mix is held back by `SOFTEN` dB, with an extra dip where the ear is tenderest. */
const SHELF = 2600, SOFTEN = -9;
const REF = { muscle: 100, pull: 100, v6: 200 };
/** How far a big block has gone from its lumpy idle to pulling, 0..1. Left in at full power, the lope reads as idling. */
export const pulling = (rpm: number) => { const t = clamp01((rpm - 0.2) / 0.4); return t * t * (3 - 2 * t); };

/** A looped run of exhaust pulses at a reference firing rate; playing it faster or slower is the revs. Built once and kept. */
const loops = new Map<string, AudioBuffer>();
function pulseLoop(ctx: BaseAudioContext, kind: keyof typeof REF) {
  const made = `${kind}@${ctx.sampleRate}`, have = loops.get(made); if (have) return have;
  const big = kind !== 'v6', sr = ctx.sampleRate, f = REF[kind], per = big ? 8 : 6, cycles = big ? 80 : 180; // several seconds long: a short loop is heard as a machine repeating itself
  const step = sr / f, n = Math.round(step * per * cycles), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let seed = kind === 'v6' ? 23 : 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // a cross-plane V8 fires unevenly from side to side (the lumpy burble); a V6 is even and busy
  const weight = kind === 'muscle' ? [1, 0.5, 0.92, 0.42, 0.7, 1, 0.38, 0.62] : kind === 'pull' ? [1, 0.84, 0.96, 0.8, 0.9, 1, 0.78, 0.88] : [1, 0.72, 0.92, 0.76, 0.96, 0.68];
  const late = kind === 'muscle' ? [0, 0.1, -0.04, 0.12, 0, 0.06, -0.08, 0.09] : kind === 'pull' ? [0, 0.025, -0.01, 0.03, 0, 0.015, -0.02, 0.022] : [0, 0, 0, 0, 0, 0];
  const tones = kind === 'muscle' ? [[68, 1, 0.015], [132, 0.6, 0.01], [255, 0.3, 0.005], [540, 0.14, 0.0025]] : kind === 'pull' ? [[92, 1.1, 0.01], [178, 0.9, 0.0065], [350, 0.5, 0.004], [720, 0.22, 0.002]] : [[205, 1, 0.0075], [410, 0.55, 0.0045], [620, 0.3, 0.003], [1040, 0.14, 0.0016]];
  // the ringing part of a bang is the same every time, so it is worked out once
  const ring = new Float32Array(Math.round(sr * (kind === 'muscle' ? 0.05 : kind === 'pull' ? 0.038 : 0.022)));
  for (let i = 0; i < ring.length; i++) for (const [hz, amp, decay] of tones) ring[i] += amp * Math.sin((6.2832 * hz * i) / sr) * Math.exp(-i / sr / decay);
  const crack = Float32Array.from(ring, (_v, i) => Math.exp(-i / sr / 0.003)), tail = Float32Array.from(ring, (_v, i) => Math.exp(-i / sr / (kind === 'muscle' ? 0.013 : kind === 'pull' ? 0.009 : 0.0055)));
  for (let k = 0; k < per * cycles; k++) {
    const turn = (6.2832 * k) / (per * cycles), drift = 1 + 0.09 * Math.sin(turn * 5) + 0.06 * Math.sin(turn * 13 + 1.7) + 0.04 * Math.sin(turn * 31 + 0.6); // swells and fades that join up end to start
    const at = Math.round((k + late[k % per] + (r() - 0.5) * (big ? 0.025 : 0.016)) * step), a = weight[k % per] * (0.91 + 0.18 * r()) * drift, grit = big ? 0.85 : 0.6;
    const len = ring.length; let soft = 0, roar = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, w = r() * 2 - 1; let v = ring[i];
      soft += (w - soft) * 0.55; v += soft * grit * crack[i];
      roar += (w - roar) * 0.09; v += roar * 2.1 * tail[i]; // the gas tearing out behind the bang: what stops it sounding like a tone
      d[(((at + i) % n) + n) % n] += v * a * Math.min(1, i / (sr * 0.0006)); // wraps round, so the loop has no seam
    }
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] *= 0.9 / peak;
  loops.set(made, buf);
  return buf;
}

/** `context` is only passed when the sound is being rendered to a file to be listened to or measured. */
export function createAudio(car: CarSound, context?: BaseAudioContext) {
  let ctx: BaseAudioContext;
  try { ctx = context ?? new AudioContext(); } catch { return null; }
  const live = ctx as AudioContext; // suspend, resume and close only exist on the real one
  const out = ctx.createGain(); out.gain.value = 0.64;
  const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.25; // heavy impacts hit hard without clipping
  // two mixes meet at the very end: your car and everything close to it, and the world outside, which has its own tone and space
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -4; master.knee.value = 4; master.ratio.value = 12; master.attack.value = 0.003; master.release.value = 0.2; // nothing is heard until the whole soundscape is ready, then all of it comes up together
  const curtain = ctx.createGain(); curtain.gain.value = 0; master.connect(curtain); curtain.connect(ctx.destination);
  const trim = ctx.createGain(); trim.gain.value = 0.84; trim.connect(master); limiter.connect(trim);
  const tender = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), top = ctx.createBiquadFilter(); tender.type = 'peaking'; tender.frequency.value = 3200; tender.Q.value = 0.9; tender.gain.value = -5; shelf.type = 'highshelf'; shelf.frequency.value = SHELF; shelf.gain.value = SOFTEN; top.type = 'lowpass'; top.frequency.value = 7000; top.Q.value = 0.5;
  out.connect(tender); tender.connect(shelf); shelf.connect(top); top.connect(limiter);
  // the world: not squeezed along with the engine, only a little taken off the very top, and a big open echo all of its own
  const outside = ctx.createGain(), sky = ctx.createBiquadFilter(), ease = ctx.createBiquadFilter(); sky.type = 'highshelf'; sky.frequency.value = 4500; sky.gain.value = -4; ease.type = 'peaking'; ease.frequency.value = 3200; ease.Q.value = 0.9; ease.gain.value = -4; outside.connect(sky); sky.connect(ease); ease.connect(master);
  {
    const hall = ctx.createConvolver(), n = Math.round(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, n, ctx.sampleRate), wet = ctx.createGain(); wet.gain.value = 0.55;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let soft = 0; for (let i = Math.round(ctx.sampleRate * (0.05 + c * 0.013)); i < n; i++) { const t = i / ctx.sampleRate; soft += ((Math.random() * 2 - 1) - soft) * 0.45; d[i] = soft * Math.exp(-t / 0.55); } }
    hall.buffer = ir; outside.connect(hall); hall.connect(wet); wet.connect(sky);
  }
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
  const pan = (x: number, to: AudioNode = engine) => { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(to); return p; };
  const osc = (type: OscillatorType, freq: number, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(to); o.start(); return o; };
  const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---- engines: each one is its own voice, a touch out of tune with its neighbour, a little to its own side
  const buffers: Partial<Record<keyof typeof REF, AudioBuffer>> = {};
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(2.4 * (i / 511.5 - 1)) / Math.tanh(2.4); // a gentle overdrive for growl
  const v12 = ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, 0.6, 0.4, 0.22, 0.12, 0.06]));
  const bottom = ctx.createBiquadFilter(); bottom.type = 'lowshelf'; bottom.frequency.value = 170; bottom.gain.value = 5; bottom.connect(engine);
  const mixdown = gain(1, bottom), jets = gain(1, engine);
  { // chest: the bottom of the engines is folded back on itself, so the weight is heard even from small speakers that cannot play the lowest notes
    const low = ctx.createBiquadFilter(), bend = ctx.createWaveShaper(), keep = ctx.createBiquadFilter(), round = ctx.createBiquadFilter(), shape = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; shape[i] = Math.tanh(5 * x + 0.7) - Math.tanh(0.7); }
    low.type = 'lowpass'; low.frequency.value = 160; bend.curve = shape; keep.type = 'highpass'; keep.frequency.value = 45; round.type = 'lowpass'; round.frequency.value = 380;
    mixdown.connect(low); low.connect(bend); bend.connect(keep); keep.connect(round); round.connect(gain(0.36, engine));
  }
  // space: a short dark echo of open air and grandstands, made up here rather than recorded
  const room = ctx.createConvolver(), roomSend = ctx.createGain(); roomSend.gain.value = 0.2;
  {
    const n = Math.round(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let soft = 0;
      for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; soft += ((Math.random() * 2 - 1) - soft) * 0.22; d[i] = soft * Math.exp(-t / 0.36) * Math.min(1, t / 0.02); }
      for (const [at, amp] of [[0.043, 0.5], [0.071, 0.4], [0.113, 0.3], [0.19, 0.2]]) { const i = Math.round((at + c * 0.006) * ctx.sampleRate); for (let k = 0; k < 90; k++) d[i + k] += amp * (1 - k / 90) * (k % 2 ? 0.4 : 0.6); }
    }
    room.buffer = ir;
  }
  mixdown.connect(roomSend); roomSend.connect(room); room.connect(engine);
  const delay = (secs: number) => { const n = ctx.createDelay(0.1); n.delayTime.value = secs; return n; };
  { // the exhaust pipe: each pulse rings on for a moment, which is most of what gives it a hollow, deep body
    const tube = delay(0.0086), damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 1500; damp.Q.value = 0.3;
    mixdown.connect(tube); tube.connect(damp); damp.connect(gain(0.46, tube)); damp.connect(gain(0.3, engine));
  }
  const echoes = [[0.019, -1], [0.031, 1]].map(([secs, x]) => { const n = delay(secs), g = gain(0.14, pan(x)); mixdown.connect(n); n.connect(g); return g; });
  // a slow random shiver, fed to each engine's level: no two firings quite alike
  const shiver = ctx.createBufferSource(), shiverLow = ctx.createBiquadFilter(); shiver.buffer = noise; shiver.loop = true; shiverLow.type = 'lowpass'; shiverLow.frequency.value = 28; shiver.connect(shiverLow); shiver.start();
  const units = car.engines.map((e, i) => {
    const bus = gain(0, pan(car.engines.length > 1 ? (i ? 0.6 : -0.6) : 0, mixdown));
    const rough = ctx.createGain(); rough.gain.value = 0; shiverLow.connect(rough); rough.connect(bus.gain);
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 650 - 530 * e.muscle; body.Q.value = 1.1; body.gain.value = 5 + 2 * e.muscle; body.connect(bus);
    const presence = ctx.createBiquadFilter(); presence.type = 'highshelf'; presence.frequency.value = 750; presence.gain.value = 9; presence.connect(body); // the bite of the exhaust: clarity without a higher note
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1400; tone.Q.value = 0.6; tone.connect(presence);
    // the throat: two resonances that climb as the pedal goes down, the "aaaRGH" of the thing opening its mouth
    const snarl = ctx.createBiquadFilter(); snarl.type = 'peaking'; snarl.frequency.value = 500; snarl.Q.value = 2.2; snarl.gain.value = 2; snarl.connect(tone);
    const throat = ctx.createBiquadFilter(); throat.type = 'peaking'; throat.frequency.value = 220; throat.Q.value = 1.8; throat.gain.value = 3; throat.connect(snarl);
    const drive = ctx.createWaveShaper(); drive.curve = curve; drive.connect(throat);
    const push = gain(1, drive); // driven harder, the growl breaks up into grit
    const mix = smooth(e.muscle, 0.3, 0.7); // mostly one kind or the other: a half-and-half sounds like two engines fighting
    const kinds = ([['muscle', mix], ['pull', mix], ['v6', 1 - mix]] as const).filter(([, w]) => w > 0.02).map(([kind, w]) => {
      const src = ctx.createBufferSource(); src.buffer = buffers[kind] ??= pulseLoop(ctx, kind); src.loop = true; const g = gain(kind === 'pull' ? 0 : w * 0.8, push); src.connect(g); src.start(0, i * 0.37);
      return { kind, src, g, w: w * 0.8 };
    });
    // under the big block: a chest note an octave below the firing
    const subGain = gain(0, bus), sub = osc('triangle', 40, subGain);
    const intake = loop('bandpass', 500, 1.4, noise, bus, i * 0.6);
    // growl: the loudness shudders at half the firing rate, which puts a second, lower voice under the first
    const growl = osc('sine', 50, ctx.createGain()), growlDepth = ctx.createGain(); growlDepth.gain.value = 0; growl.disconnect(); growl.connect(growlDepth); growlDepth.connect(bus.gain);
    // roar: low noise let out in gulps, one per firing
    const roarOut = pan(car.engines.length > 1 ? (i ? 0.8 : -0.8) : 0, mixdown), gulp = gain(0, roarOut), roar = loop('bandpass', 300, 0.7, air, gulp, i * 1.7 + 0.2); roar.g.gain.value = 1;
    const beat = osc('sawtooth', 100, ctx.createGain()), beatDepth = ctx.createGain(); beatDepth.gain.value = 0; beat.disconnect(); beat.connect(beatDepth); beatDepth.connect(gulp.gain);
    // rattle: loose bodywork buzzing along
    const chop = gain(0, roarOut), clank = loop('bandpass', i ? 340 : 275, 11, noise, chop, i * 0.8 + 0.5); clank.g.gain.value = 1;
    const buzz = osc('square', 30, ctx.createGain()), buzzDepth = ctx.createGain(); buzzDepth.gain.value = 0; buzz.disconnect(); buzz.connect(buzzDepth); buzzDepth.connect(chop.gain);
    // the nozzle behind it: two slightly parted voices (the V12 shimmer) with the sharp top taken off, plus a thread of rushing gas
    const jet = gain(0, pan(car.engines.length > 1 ? (i ? 0.8 : -0.8) : 0, jets)), soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1400; soft.Q.value = 0.4; soft.connect(jet);
    const whine = [-6, 7].map((cents) => { const o = ctx.createOscillator(); o.setPeriodicWave(v12); o.detune.value = cents + (i ? 4 : -4); o.frequency.value = 110; o.connect(soft); o.start(); return o; });
    const shimmer = ctx.createOscillator(), depth = ctx.createGain(); shimmer.frequency.value = i ? 6.3 : 5.4; depth.gain.value = 5; shimmer.connect(depth); depth.connect(whine[0].detune); shimmer.start();
    const gas = loop('bandpass', 400, 2.2, noise, jet, i * 0.9 + 0.3);
    return { e, bus, body, tone, push, throat, snarl, growl, growlDepth, roar, gulp, beat, beatDepth, chop, buzz, buzzDepth, rough, kinds, sub, subGain, intake, jet, soft, whine, gas, revs: createRevs(e.spool), tune: i ? 1.011 : 0.993, flutter: 0, next: 0 };
  });
  const heart = createRevs(0.42 * car.engines.reduce((t, e) => t + e.spool, 0) / Math.max(1, car.engines.length));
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
  const rush = [-0.9, 0.9].map((x, i) => loop('lowpass', 300, 0.4, air, pan(x), 0.4 + i * 2.6)); // a separate wind at each ear
  const sides = [-0.75, 0.75].map((x, i) => ({ ...loop('bandpass', 320, 0.9, air, pan(x), 1.3 + i * 1.9), level: 0.5, next: 0 }));
  let passAt = 1.5;
  function buffet(now: number, strength: number) {
    const src = ctx.createBufferSource(); src.buffer = air; const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), dur = 0.55 + Math.random() * 0.7, from = Math.random() < 0.5 ? -1 : 1, top = 450 + Math.random() * 550;
    f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(top, now); f.frequency.exponentialRampToValueAtTime(top * 0.42, now + dur);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(strength, now + dur * 0.38); g.gain.linearRampToValueAtTime(0, now + dur);
    p.pan.setValueAtTime(from * 0.9, now); p.pan.linearRampToValueAtTime(-from * 0.5, now + dur);
    src.connect(f); f.connect(g); g.connect(p); p.connect(engine); src.start(now, Math.random() * 3); src.stop(now + dur + 0.05);
  }

  // ---- the other cars: a few voices, handed to whoever is nearest
  const voices = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    // left and right by the speakers, ahead and behind by its tone: most of an engine is too deep for headphone tricks to place
    const place = pan(0), out2 = ctx.createBiquadFilter(); out2.type = 'lowshelf'; out2.frequency.value = 200; out2.gain.value = 0; out2.connect(place);
    const level = gain(0, out2), far = ctx.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 900;
    // their own voice: a raspy edge where yours is quietest
    const rasp = ctx.createBiquadFilter(); rasp.type = 'peaking'; rasp.frequency.value = 680 + (i % 3) * 70; rasp.Q.value = 1; rasp.gain.value = 10;
    far.connect(rasp); rasp.connect(level);
    const kinds = (['pull', 'v6'] as const).map((kind) => { const src = ctx.createBufferSource(); src.buffer = buffers[kind] ??= pulseLoop(ctx, kind); src.loop = true; const g = gain(0, far); src.connect(g); src.start(0, 0.23 + i * 0.41); return { kind, src, g }; });
    out2.connect(roomSend);
    const nozzle = gain(0, out2), dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 640; dull.connect(nozzle);
    const whistle = ctx.createOscillator(), hush = ctx.createGain(); whistle.setPeriodicWave(v12); whistle.frequency.value = 110; whistle.connect(hush); hush.connect(dull); whistle.start();
    // and the recordings, once they have arrived, in place of the made-up voice
    const tape = createRecordedRival(ctx, far, dull, i * 0.41);
    return { id: '', level, far, out: out2, place, kinds, nozzle, dull, whistle, hush, tape, rpm: IDLE };
  });
  const tempers = new Map<string, { want: number; until: number }>(); // each driver on the grid blipping to their own nerves
  const sides2 = new Map<string, number>(); // whether each car was in front or behind, to hear it go by
  /** one rush of noise from one side */
  function whoosh(now: number, from: number, strength: number, top: number, dur: number) {
    const src = ctx.createBufferSource(); src.buffer = air; const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(top, now); f.frequency.exponentialRampToValueAtTime(top * 0.35, now + dur);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(strength, now + dur * 0.3); g.gain.linearRampToValueAtTime(0, now + dur);
    p.pan.value = Math.max(-1, Math.min(1, from * 1.4)); src.connect(f); f.connect(g); g.connect(p); p.connect(engine); src.start(now, Math.random() * 3); src.stop(now + dur + 0.05);
  }
  function others(now: number, dt: number, rivals: RivalSound[], grid: boolean) {
    const near = rivals.filter((r) => r.dist < EARSHOT).sort((a, b) => a.dist - b.dist).slice(0, voices.length);
    for (const v of voices) if (v.id && !near.some((r) => r.id === v.id)) { v.id = ''; v.level.gain.setTargetAtTime(0, now, 0.12); v.nozzle.gain.setTargetAtTime(0, now, 0.12); }
    for (const r of near) {
      let v = voices.find((x) => x.id === r.id);
      if (!v) { v = voices.find((x) => !x.id); if (!v) continue; v.id = r.id; }
      let t = tempers.get(r.id); if (!t) tempers.set(r.id, (t = { want: IDLE, until: now + Math.random() * 0.6 }));
      if (grid && now >= t.until) { const stab = t.want < 0.4; t.want = stab ? 0.5 + Math.random() * 0.46 : IDLE + Math.random() * 0.14; t.until = now + (stab ? 0.14 + Math.random() * 0.45 : 0.1 + Math.random() * 0.7); }
      const want = grid ? t.want : launchRevs(IDLE + (FULL - IDLE) * clamp01(r.throttle), roadRevs(r.fast), r.fast * car.top);
      v.rpm += (want - v.rpm) * (1 - Math.exp(-(want > v.rpm ? 9 : 4) * dt));
      const revs = capRevs(v.rpm, r.fast), big = r.muscle > 0.5, pass = doppler(r.closing), bend = pass * ownPitch(r.id), taped = v.tape.ready;
      // where it is: 1 dead ahead, -1 dead astern
      const along = Math.max(-1, Math.min(1, r.ahead / Math.max(1, r.dist))), front = smooth(along, 0, 0.8), back = smooth(-along, 0, 0.8);
      for (const k of v.kinds) { k.src.playbackRate.setTargetAtTime((firing(big, revs) / REF[k.kind]) * bend, now, 0.04); k.g.gain.setTargetAtTime(!taped && (k.kind === 'pull') === big ? 1 : 0, now, 0.05); }
      v.hush.gain.value = taped ? 0 : 1; v.dull.frequency.value = taped ? 1300 : 640;
      v.tape.set(revs, r.muscle, ownTone(r.id), pass, r.fast, now);
      const reach = rivalReach(r.dist), spin = clamp01((v.rpm - IDLE) / (FULL - IDLE));
      v.level.gain.setTargetAtTime(reach * (grid ? 0.1 + 0.14 * spin : 0.14 * (0.7 + 0.3 * clamp01(r.throttle))), now, grid ? 0.05 : 0.08);
      v.whistle.frequency.setTargetAtTime(spoolNote(grid ? spin : clamp01(r.throttle), r.fast, 0) * bend, now, 0.06);
      // ahead of you, you are looking into its nozzle: the whine is clear. Behind, you get its chest and little whine
      v.nozzle.gain.setTargetAtTime(0.035 * reach * (0.2 + 0.8 * (grid ? spin : clamp01(r.throttle))) * (1 + 1.3 * front - 0.85 * back), now, 0.07);
      v.out.gain.setTargetAtTime(4 * back - 4 * front, now, 0.1);
      v.far.frequency.setTargetAtTime((600 + 2200 / (1 + r.dist / 30)) * (1 - 0.45 * back), now, 0.1); // distance takes the edge off, and so does being behind
      const across = Math.max(-1, Math.min(1, r.pan));
      v.place.pan.setTargetAtTime(across * 0.95, now, 0.06);
    }
    for (const r of rivals) {
      const side = Math.sign(r.ahead), before = sides2.get(r.id);
      if (before !== undefined && side !== before && r.dist < 10 && Math.abs(r.closing) > 2.5) whoosh(now, r.pan, 0.45 * Math.min(1, Math.abs(r.closing) / 14) * (1 - r.dist / 14), 700, 0.55);
      sides2.set(r.id, side);
    }
  }

  const hiss = loop('bandpass', 950, 0.6), rumble = loop('lowpass', 140, 0.7);
  // the world drops back as you take off, so that what you hear then is your car
  const behind = ctx.createGain(); behind.connect(outside);
  const world = createAmbience(ctx, behind, air);
  // the crowd is a real recording, published beside the page; without it the rest still plays
  const loadCrowd = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { world.recording(b); arrived++; });
  const loadApplause = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { world.applause(b); arrived++; });
  const loadWin = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { world.winning(b); arrived++; });
  /** fetch a recording published beside the page; a test or a render hands its own over instead */
  const published = (name: string, load: (data: ArrayBuffer) => Promise<void>) => void fetch(`sound/${name}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then(load).catch((e) => console.warn(`${name} recording not loaded`, e));
  let arrived = 0, raised = false, waited = 0; // recordings in, of RECORDINGS
  if (!context) { published('crowd', loadCrowd); published('applause', loadApplause); published('win', loadWin); }
  // your engine is a recording too; until it arrives (or if it never does) the made-up one below plays
  const recorded = createRecordedEngine(ctx, curve, shiverLow, bottom, roomSend);
  const loadEngine = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { recorded.load(b); for (const v of voices) v.tape.load(b); arrived++; });
  // and so are the emitters, the turbine and the wind
  const rig = createRecordedAir(ctx, curve, engine);
  const loadAir = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { rig.load(b); for (const v of voices) v.tape.loadAir(b); arrived++; });
  // hits sit with your car; so do the crew's tools
  const hits = createHits(ctx, out), tools = createPitTools(ctx, out);
  const loadHits = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { hits.load(b); arrived++; });
  const loadPit = (data: ArrayBuffer) => ctx.decodeAudioData(data).then((b) => { tools.load(b); arrived++; });
  if (!context) { published('engine', loadEngine); published('air', loadAir); published('hits', loadHits); published('pit', loadPit); }
  let hitAt = -1, hitWeight = 0;
  let muted = false, held = false, then = ctx.currentTime, lifted = 0, popAt = 0, was = 0;
  let before = 0, strain = 0, kick = 0, flare = 0, offFor = 9, onFor = 0, airtime = 0, landed = 0, waiting = false;
  /** a short shaped breath of noise (the intake gulping, the exhaust letting go) */
  function breath(now: number, f0: number, f1: number, peak: number, dur: number) {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; const f = ctx.createBiquadFilter(), g = gain(0, engine); f.type = 'bandpass'; f.Q.value = 1.3;
    f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(f1, now + dur); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(peak, now + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
    src.connect(f); f.connect(g); src.start(now, Math.random()); src.stop(now + dur + 0.05);
  }
  /** a deep, falling thud of a note */
  function thud(now: number, f0: number, f1: number, peak: number, dur: number) {
    const o = ctx.createOscillator(), g = gain(0, engine); o.type = 'sine'; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(peak, now + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, now + dur); o.connect(g); o.start(now); o.stop(now + dur + 0.02);
  }

  return {
    drive({ speed, throttle, power, load, slide, rough, traffic = 0, airborne = false, compression = 0, edge = 0, rivals = [], grid = false, world: round, pit = false, hold = false }: DriveSound) {
      const now = ctx.currentTime, dt = Math.min(0.1, Math.max(0, now - then));
      then = now;
      // after three seconds come up regardless: a recording that will not load must not leave the race silent
      if (!raised && !hold && (arrived >= RECORDINGS || (waited += dt) > 3)) { raised = true; curtain.gain.setValueAtTime(0, now); curtain.gain.linearRampToValueAtTime(1, now + 1.2); }
      tools.set(pit, now);
      const cut = cornerCut(load, slide);
      const fast = clamp01(speed / Math.max(1, car.top)); // road speed as a share of flat out: all the thrusters listen to
      // how hard it is pulling right now: hard acceleration, not just an open throttle
      const accel = dt > 0 ? (speed - before) / dt : 0; before = speed;
      strain += (clamp01(accel / 11) * clamp01(throttle) - strain) * (1 - Math.exp(-(accel > 0 ? 5 : 1.5) * dt)); // lets go slowly: a corner must not sound like the engine giving up
      // stamping on the throttle and lifting off it are each heard once
      if (throttle > 0.5 && offFor > 0.3) { kick = 0.1; breath(now, 160, 430, 0.2, 0.3); thud(now, 90, 55, 0.12, 0.22); }
      if (throttle <= 0.1 && onFor > 0.4 && speed > 8) breath(now, 560, 150, 0.04 + 0.1 * fast, 0.55);
      // feathering the key is not a new stamp each time
      offFor = throttle <= 0.1 ? offFor + dt : 0; onFor = throttle > 0.5 ? onFor + dt : 0;
      kick *= Math.exp(-7 * dt);
      if (!airborne && airtime > 0.2) { landed = 1; thud(now, 105, 42, 0.2, 0.35); breath(now, 380, 120, 0.12, 0.35); }
      airtime = airborne ? airtime + dt : 0; landed *= Math.exp(-4 * dt);
      const flying = airtime > 0.1; // a skip over a crest does not count
      flare += ((flying && throttle > 0.3 ? 0.14 : 0) - flare) * (1 - Math.exp(-9 * dt)); // nothing under it: the engines run free
      if (waiting && !grid && speed < 8) { strain = 1; thud(now, 84, 36, 0.42, 0.55); breath(now, 140, 520, 0.3, 0.6); } // the leash comes off
      waiting = grid;
      roomSend.gain.setTargetAtTime(grid ? 0.55 : 0.28 + 0.2 * edge * smooth(speed, 10, 40), now, grid ? 0.1 : 0.7);
      for (const g of echoes) g.gain.setTargetAtTime(0.14 + 0.24 * edge * smooth(speed, 10, 40), now, 0.12);
      let revved = 0, pressed = 0, working = 0;
      const own = recorded.ready ? 0 : 1, synth = rig.ready ? 0 : 1; // the made-up sounds only play when there is no recording
      for (const u of units) {
        const pedal = u.revs(throttle, cut, dt); revved += pedal / units.length; // your engine answers your throttle
        const surge = u.flutter * (grid || speed < 6 ? 0.028 : 0.009); // straining: it never quite holds still
        const rpm = Math.max(IDLE * 0.9, Math.min(1.05, capRevs(pedal + kick, fast) + flare + surge));
        const floored = clamp01((pedal - IDLE) / (FULL - IDLE)); // how far the pedal is down, however fast the car is going
        const on = floored;
        if (now >= u.next) { u.next = now + 0.09 + Math.random() * 0.16; u.flutter = Math.random() * 2 - 1; } // held flat out it still never sits perfectly still
        const m = u.e.muscle;
        pressed += floored / units.length; working += on / units.length;
        const go = pulling(rpm);
        for (const k of u.kinds) {
          k.src.playbackRate.setTargetAtTime((firing(k.kind !== 'v6', rpm) / REF[k.kind]) * u.tune * (1 + u.flutter * 0.012), now, 0.05);
          if (k.kind !== 'v6') k.g.gain.setTargetAtTime(k.w * (k.kind === 'pull' ? go : 1 - go), now, 0.08);
        }
        u.body.frequency.setTargetAtTime(650 - 530 * m + 100 * m * rpm, now, 0.08); // the exhaust's thump climbs with the revs
        u.tone.frequency.setTargetAtTime(1100 + on * (2600 - 800 * m) + rpm * (1000 - 400 * m) + strain * 700, now, 0.1);
        u.push.gain.setTargetAtTime(own * (0.85 + 0.35 * on + 0.65 * strain), now, 0.15);
        const level = (0.019 + 0.03 * on + 0.014 * rpm) * (1.05 + 0.1 * m) * (1 - 0.22 * m * go) * (1 + 0.08 * strain) * (1 - 0.14 * smooth(fast, 0.75, 1)) / Math.sqrt(units.length); // flat out the engine steps back and lets the air come forward
        u.bus.gain.setTargetAtTime(level * (1 + u.flutter * 0.07), now, 0.07);
        const fire = firing(m > 0.5, rpm), weight = level;
        u.throat.frequency.setTargetAtTime(190 + 250 * floored + 90 * rpm, now, 0.09); u.throat.gain.setTargetAtTime(2 + 6 * floored + 2 * strain, now, 0.09);
        u.snarl.frequency.setTargetAtTime(430 + 330 * floored + 120 * rpm, now, 0.09); u.snarl.gain.setTargetAtTime(1 + 4.5 * floored + 2 * strain, now, 0.09);
        u.growl.frequency.setTargetAtTime(fire / 2, now, 0.04); u.growlDepth.gain.setTargetAtTime(weight * (0.14 + 0.28 * floored), now, 0.09);
        const bellow = (0.02 + 0.075 * floored + 0.03 * rpm + 0.04 * strain) / Math.sqrt(units.length);
        u.beat.frequency.setTargetAtTime(fire, now, 0.04); u.gulp.gain.setTargetAtTime(own * bellow, now, 0.08); u.beatDepth.gain.setTargetAtTime(own * bellow * 0.9, now, 0.08);
        u.roar.f.frequency.setTargetAtTime(200 + 260 * floored + 120 * rpm, now, 0.1);
        // the rattle is worst when all that power has nowhere to go
        const caged = (1 - smooth(speed, 2, 30)) * (0.45 + 0.55 * floored) + 0.35 * strain + 0.25 * rough + 0.5 * landed;
        const shake = ((0.06 + 0.07 * own) * caged) / Math.sqrt(units.length);
        u.buzz.frequency.setTargetAtTime(fire / 4, now, 0.04); u.chop.gain.setTargetAtTime(shake, now, 0.08); u.buzzDepth.gain.setTargetAtTime(shake, now, 0.08);
        u.rough.gain.setTargetAtTime(level * (3.5 + 4 * (1 - on)), now, 0.1); // lumpier off the power than on it
        u.sub.frequency.setTargetAtTime(Math.max(28, firing(true, rpm) / 2), now, 0.05);
        u.subGain.gain.setTargetAtTime(own * (0.3 + 0.55 * m * m) * (0.35 + 0.5 * on) * (0.65 + 0.35 * floored) * (1 - 0.15 * go) * (1 + 0.6 * strain), now, 0.08); // the deep note eases a little as it pulls
        u.intake.f.frequency.setTargetAtTime(firing(m > 0.5, rpm) * (m > 0.5 ? 3 : 2), now, 0.05);
        u.intake.g.gain.setTargetAtTime(own * on * on * rpm * 0.35, now, 0.07);
        // the turbine: its weight and pitch come from road speed, only brushed by the throttle
        const note = thrusterNote(fast, u.e.whistle) * u.tune;
        for (const o of u.whine) o.frequency.setTargetAtTime(note, now, 0.25);
        u.soft.frequency.setTargetAtTime(1100 + 700 * fast + 200 * u.e.whistle, now, 0.25);
        u.gas.f.frequency.setTargetAtTime(note * 2.02, now, 0.25);
        u.jet.gain.setTargetAtTime((0.042 * fast ** 1.3 * (0.86 + 0.14 * clamp01(throttle)) * (1 - 0.1 * cut)) / Math.sqrt(units.length) * synth, now, 0.3);
        u.gas.g.gain.setTargetAtTime(0.55, now, 0.1);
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
        for (const [o, m] of w.oscs) o.frequency.setTargetAtTime(w.base * m * (1 + speed * 0.0022 + work * 0.05 - 0.16 * compression - 0.2 * (flying ? 1 : 0)), now, 0.07);
        w.level.gain.setTargetAtTime(synth * 0.03 * (1 + 0.35 * work - 0.25 * smooth(speed, 30, 75)) * (1 + 0.9 * compression + 0.8 * landed) * (flying ? 0.3 : 1), now, 0.07); // squashed it groans, in the air it all but lets go
      }
      // wind: quiet, and never the same for long
      const s = smooth(speed, 10, 85) ** 1.2;
      for (const r of rush) { r.f.frequency.setTargetAtTime(350 + speed * 9, now, 0.3); r.g.gain.setTargetAtTime(synth * s * 0.045, now, 0.3); }
      for (const g of sides) {
        if (now >= g.next) { g.next = now + 0.35 + Math.random() * 1.3; g.level = Math.random() ** 2; g.f.frequency.setTargetAtTime(280 + Math.random() * 450 + speed * 2.5 * g.level, now, 0.35); }
        g.g.gain.setTargetAtTime(synth * s * (0.006 + 0.2 * g.level), now, 0.28);
      }
      if (synth && speed > 18 && now >= passAt) { passAt = now + 0.9 + Math.random() * 2.6; buffet(now, s * (0.09 + 0.24 * Math.random())); }
      hiss.g.gain.setTargetAtTime(Math.max(0, slide - 0.2) * 0.16, now, 0.06);     // rear stepping out
      rumble.g.gain.setTargetAtTime(rough * Math.min(1, speed / 30) * 0.32, now, 0.08); // bumps through the cushion
      others(now, dt, rivals, grid);
      if (round && !hold) world.update(round, speed, grid, now, dt);
      // make room: only on the power, and less on the grid where your own revving should lead
      const room2 = 1 - Math.max(0, ...rivals.map((r) => giveWay(r.dist, throttle))) * (grid ? 0.4 : 1);
      // the recording's revs climb over about a second, so you hear it come up through its range; its level answers at once
      const held = capRevs(heart(throttle, cut * 0.5, dt) + kick, fast) + flare + (grid ? (units[0]?.flutter ?? 0) * 0.02 : 0);
      recorded.set(Math.max(IDLE * 0.9, Math.min(1.05, held)), muscle, pressed * revCeiling(fast), working, room2, now); // bright only as the revs are; loud as the pedal
      rig.set({ speed, work: clamp01(load * 0.8 + slide), squash: compression + 0.8 * landed, flying: airtime > 0.1, fast: clamp01(speed / car.top) }, now);
      behind.gain.setTargetAtTime(1 - 0.5 * smooth(speed, 4, 30), now, 0.7);
      mixdown.gain.setTargetAtTime(room2, now, room2 < 1 ? 0.12 : 0.35); jets.gain.setTargetAtTime(room2, now, 0.2);
      void traffic; void power;
    },
    /**
     * Impacts are built in layers so heavy ones feel physical without needing exaggerated physics: a sub-bass thump that drops in pitch,
     * a body of mid noise, a bright crunch with crackle, a metallic ring on heavy hits, and a low rumble tail. Walls add a scrape.
     * `power` is the closing speed (m/s); `level` lets nearby hits that are not the player's be heard quietly.
     */
    impact(kind: 'car' | 'wall' | 'land', power: number, level = 1) {
      const t = ctx.currentTime, p = Math.max(0, Math.min(1.4, power / 14));
      // one crash is heard once: what follows at once (the wall behind the car, a second car) is part of it unless it is far bigger
      if (kind !== 'land') { if (t - hitAt < 0.3 && p * level < hitWeight * 2) return; hitAt = t; hitWeight = p * level; }
      const vary = () => 0.78 + 0.5 * Math.random(); // the weight under the blow is never quite the same either
      // the recordings carry the metal; the made-up layers step back to being the weight under it
      const metal = hits.ready && kind !== 'land', sc = level * (0.2 + 0.95 * p) * (metal ? 0.45 : 1);
      if (metal) hits.play(p, level, t, kind === 'wall');
      const env = (g: GainNode, peak: number, decay: number) => { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay); };
      const burst = (type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, decay: number, delay = 0) => {
        const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(), g = gain(0); f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t + delay); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + delay + decay);
        g.gain.setValueAtTime(peak, t + delay); g.gain.exponentialRampToValueAtTime(0.0008, t + delay + decay); s.connect(f); f.connect(g); s.start(t + delay); s.stop(t + delay + decay + 0.05);
      };
      const sub = ctx.createOscillator(), sg = gain(0); sub.type = 'sine'; sub.frequency.setValueAtTime((70 + 55 * (1 - p)) * vary(), t); sub.frequency.exponentialRampToValueAtTime(34, t + 0.32); env(sg, 0.7 * sc, 0.38 * vary()); sub.connect(sg); sub.start(t); sub.stop(t + 0.42);
      burst('bandpass', (kind === 'wall' ? 950 : 600) * vary(), 240, 0.9, 0.55 * sc, (0.12 + 0.12 * p) * vary());                       // body
      burst('lowpass', 260 * vary(), 90, 0.7, 0.45 * sc, (0.45 + 0.5 * p) * vary());                                                // rumble tail
      if (p > 0.3 && !metal) for (let i = 0; i < 2 + Math.round(p * 4); i++) burst('bandpass', 1900, 1100, 0.7, (0.2 + 0.15 * Math.random()) * sc, 0.03 + 0.04 * Math.random(), i * (0.012 + 0.02 * Math.random())); // crunch and crackle
      if (p > 0.5 && kind !== 'land' && !metal) for (const m of [1, 1.51, 2.13]) { const o = ctx.createOscillator(), g = gain(0); o.type = 'triangle'; o.frequency.value = (kind === 'wall' ? 230 : 180) * m * (0.94 + 0.12 * Math.random()); env(g, 0.05 * sc, 0.35 + 0.25 * p); o.connect(g); o.start(t); o.stop(t + 0.7); } // metallic ring
      if (kind === 'wall' && !metal) burst('bandpass', 850 * vary(), 360, 1.4, 0.16 * sc * vary(), (0.3 + 0.3 * p) * vary(), 0.03);                      // scrape along the barrier
    },
    /** quiet the cars and the wind (a moment held still), or bring them back */
    hush(on: boolean) { for (const g of [engine, outside]) g.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, on ? 0.02 : 0.25); },
    /** two soft thumps: a heart going */
    cheer(strength: number) { world.cheer(strength); },
    /** you took the flag first */
    win() { world.win(); },
    loadApplause, loadWin, loadCrowd, loadEngine, loadAir, loadHits, loadPit,
    gasp(level: number) { world.gasp(level); },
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
    setVolume(x: number) { out.gain.setTargetAtTime(x, ctx.currentTime, 0.05); outside.gain.setTargetAtTime(x / 0.64, ctx.currentTime, 0.05); },
    pause(on: boolean) { held = on; void (on || muted ? live.suspend() : live.resume()); },
    setMuted(m: boolean) { muted = m; void (muted || held ? live.suspend() : live.resume()); },
    close() { void live.close(); },
  };
}
