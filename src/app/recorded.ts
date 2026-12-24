/**
 * Your car's engine, made from a recording of a race car: three short loops (cut by scripts/engine-loops.py), slid up and down in pitch and
 * faded between as the revs climb. Nothing here goes higher than the recording's own cruising note.
 */
export const LOOPS = { low: { at: 0.1, secs: 1.98789, note: 269 }, mid: { at: 2.28789, secs: 3.13599, note: 472 }, high: { at: 5.62388, secs: 1.27245, note: 540 } } as const;
type Loop = keyof typeof LOOPS;
const NAMES = Object.keys(LOOPS) as Loop[];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TOP_NOTE = 500;

/** The note (Hz) the engine sings at these revs: a deep burble at idle, the racing note at the top. A big block sits a little lower. */
export const engineNote = (rpm: number, muscle: number) => Math.min(TOP_NOTE, (140 + 400 * clamp01((rpm - 0.14) / 0.86) ** 0.9) * (1 - 0.1 * muscle));
/**
 * How much of each loop is heard at a note, by power. The top loop is the moment the car gets into its high range, and hands back to
 * the cruising loop, the steadiest of them, which is the only one heard flat out: that is where you sit for minutes on end.
 */
export function engineMix(note: number): Record<Loop, number> {
  const up = smooth(note, 200, 270), kick = smooth(note, 262, 292) * (1 - smooth(note, 325, 352)); // clear of where a corner drops to
  return { low: Math.sqrt(1 - up), mid: Math.sqrt(up * (1 - kick)), high: Math.sqrt(up * kick) };
}

export function createRecordedEngine(ctx: BaseAudioContext, curve: Float32Array<ArrayBuffer>, shake: AudioNode, out: AudioNode, wet: AudioNode) {
  const push = ctx.createGain(), bite = ctx.createWaveShaper(), tone = ctx.createBiquadFilter(), level = ctx.createGain(), lope = ctx.createGain();
  bite.curve = curve; tone.type = 'lowpass'; tone.frequency.value = 1800; tone.Q.value = 0.5; level.gain.value = 0; lope.gain.value = 0;
  push.connect(bite); bite.connect(tone); tone.connect(level); level.connect(out); level.connect(wet); shake.connect(lope); lope.connect(level.gain);
  let loops: { name: Loop; src: AudioBufferSourceNode; g: GainNode }[] = [];
  return {
    get ready() { return loops.length > 0; },
    load(buffer: AudioBuffer) {
      loops = NAMES.map((name) => {
        const src = ctx.createBufferSource(), g = ctx.createGain(), { at, secs } = LOOPS[name];
        src.buffer = buffer; src.loop = true; src.loopStart = at; src.loopEnd = at + secs; g.gain.value = 0; src.connect(g); g.connect(push); src.start(0, at);
        return { name, src, g };
      });
    },
    /** `floored` is how far the pedal is down, `on` how hard the engine is working for the speed, `room` gives way to a car close by */
    set(rpm: number, muscle: number, floored: number, on: number, room: number, now: number) {
      const note = engineNote(rpm, muscle), mix = engineMix(note), idle = 1 - smooth(note, 140, 260);
      for (const l of loops) { l.src.playbackRate.setTargetAtTime(note / LOOPS[l.name].note, now, 0.05); l.g.gain.setTargetAtTime(mix[l.name], now, 0.07); }
      const drive = 0.55 + 0.35 * idle; // grittiest ticking over
      // tucked into the crowd at idle; it comes right out as it takes off, and again as the top note arrives
      const loud = (0.18 + 0.15 * on + 0.07 * floored) * (1 + 0.25 * smooth(note, 340, 440)) * (0.9 / drive) * room;
      push.gain.setTargetAtTime(drive, now, 0.1);
      tone.frequency.setTargetAtTime(1500 + 1700 * floored + 300 * on, now, 0.1); // off the pedal it darkens
      level.gain.setTargetAtTime(loud, now, 0.07); lope.gain.setTargetAtTime(loud * 1.6 * idle * (1 - floored), now, 0.1); // lumpy at idle
      return note;
    },
  };
}

/** The other cars sing from the same recordings, each a step below your own: told apart, and never the higher noise. */
export const ownTone = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return 0.76 + (h % 5) * 0.035; };
/** Another car's note, Hz: a passing car bends up and down, but still never past the top of your own. */
export const rivalNote = (rpm: number, muscle: number, tone: number, bend: number) => Math.min(TOP_NOTE, engineNote(rpm, muscle) * tone * bend);

/** One other car from the recordings: its engine into `engine`, its turbine into `turbine`. `apart` keeps two cars' loops out of step. */
export function createRecordedRival(ctx: BaseAudioContext, engine: AudioNode, turbine: AudioNode, apart: number) {
  const drive = ctx.createGain(), spin = ctx.createGain(); drive.gain.value = 0.85; spin.gain.value = 1.05; drive.connect(engine); spin.connect(turbine);
  let loops: { name: Loop; src: AudioBufferSourceNode; g: GainNode }[] = [], whine: AudioBufferSourceNode | null = null;
  const loop = (buffer: AudioBuffer, at: number, secs: number, to: AudioNode) => {
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.loopStart = at; src.loopEnd = at + secs; src.connect(to); src.start(0, at + (apart % secs)); return src;
  };
  return {
    get ready() { return loops.length > 0; },
    load(buffer: AudioBuffer) { loops = NAMES.map((name) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(drive); return { name, g, src: loop(buffer, LOOPS[name].at, LOOPS[name].secs, g) }; }); },
    loadAir(buffer: AudioBuffer) { whine = loop(buffer, AIR.turbine.at, AIR.turbine.secs, spin); },
    set(rpm: number, muscle: number, tone: number, bend: number, fast: number, now: number) {
      const mix = engineMix(engineNote(rpm, muscle)), note = rivalNote(rpm, muscle, tone, bend);
      for (const l of loops) { l.src.playbackRate.setTargetAtTime(note / LOOPS[l.name].note, now, 0.04); l.g.gain.setTargetAtTime(mix[l.name], now, 0.07); }
      whine?.playbackRate.setTargetAtTime(Math.min(2.6, (1 + 1.6 * turbineCurve(fast)) * tone * bend), now, 0.08);
    },
  };
}

/**
 * How far up its spool the turbine is at a share of top speed. Not a straight line: cars spend most of a race above three quarters of
 * their speed, so the last quarter is given half of the whole climb.
 */
export const turbineCurve = (fast: number) => clamp01(fast) ** 2.41;

/** The rest of the car, from recordings too (assets/sound/air.mp3, cut by scripts/air-loops.py): the emitters, the turbine and the wind. */
export const AIR = { hum: { at: 0.1, secs: 10.5 }, strain: { at: 10.8, secs: 6.1 }, turbine: { at: 17.1, secs: 7 }, wind: { at: 24.3, secs: 22 } } as const;
type Air = keyof typeof AIR;

export function createRecordedAir(ctx: BaseAudioContext, curve: Float32Array<ArrayBuffer>, out: AudioNode) {
  const level = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; };
  const levels = { hum: level(), strain: level(), turbine: level(), wind: level() };
  const soften = ctx.createBiquadFilter(); soften.type = 'lowpass'; soften.frequency.value = 600; soften.Q.value = 0.4; soften.connect(levels.wind);
  // the deepest of these would be lost on small speakers: a little drive gives them overtones those can play
  const heard = (to: AudioNode) => { const w = ctx.createWaveShaper(); w.curve = curve; w.connect(to); return w; };
  const inlets: Record<Air, AudioNode> = { hum: heard(levels.hum), strain: heard(levels.strain), turbine: heard(levels.turbine), wind: soften };
  let loops: Partial<Record<Air, AudioBufferSourceNode>> = {};
  let ready = false;
  return {
    get ready() { return ready; },
    load(buffer: AudioBuffer) {
      loops = {};
      for (const name of Object.keys(AIR) as Air[]) {
        const src = ctx.createBufferSource(), { at, secs } = AIR[name];
        src.buffer = buffer; src.loop = true; src.loopStart = at; src.loopEnd = at + secs; src.connect(inlets[name]); src.start(0, at); loops[name] = src;
      }
      ready = true;
    },
    set(c: { speed: number; work: number; squash: number; flying: boolean; fast: number }, now: number) {
      if (!ready) return;
      const lift = 1 + c.speed * 0.0022 + c.work * 0.05 - (c.flying ? 0.2 : 0), air = c.flying ? 0.3 : 1;
      for (const name of ['hum', 'strain'] as const) loops[name]!.playbackRate.setTargetAtTime(lift - 0.12 * clamp01(c.squash), now, 0.1);
      levels.hum.gain.setTargetAtTime(0.095 * air, now, 0.15);
      levels.strain.gain.setTargetAtTime(0.11 * clamp01(c.work + c.squash) * air, now, 0.15); // the emitters working: corners, slides, landings
      // the turbine goes by road speed alone, and sits under the engine
      loops.turbine!.playbackRate.setTargetAtTime(1 + 1.6 * turbineCurve(c.fast), now, 0.15);
      levels.turbine.gain.setTargetAtTime(0.05 + 0.21 * clamp01(c.fast) ** 1.3, now, 0.15);
      const wind = smooth(c.speed, 10, 85) ** 1.2;
      soften.frequency.setTargetAtTime(600 + 2200 * wind, now, 0.3);
      levels.wind.gain.setTargetAtTime(0.5 * wind, now, 0.3);
    },
  };
}

/** The metal-on-metal hits (assets/sound/hits.mp3) and the pit crew's tools (assets/sound/pit.mp3), both cut by scripts/hit-sounds.py. */
export const HITS = {
  knock: { at: 0, secs: 0.54 }, crunch: { at: 0.74, secs: 0.8 }, slam: { at: 1.74, secs: 0.395 },
  smash: { at: 2.335, secs: 0.372 }, clang: { at: 2.907, secs: 0.404 }, bang: { at: 3.511, secs: 0.638 },
} as const;
/** The wall's own voice, in the same file: heard together with a blow when it is concrete that was hit. */
export const CONCRETE = { slab: { at: 4.349, secs: 1.232 }, rubble: { at: 5.781, secs: 0.805 } } as const;
export type Hit = keyof typeof HITS;
const STRIKES = Object.keys(HITS) as Hit[];
/** How one impact sounds: one recorded blow, reshaped. */
export interface Strike { name: Hit; rate: number; /** how long it is let ring, s */ length: number; /** 0..1 */ gain: number; attack: number; ring: number; bright: number; top: number; pan: number }
/**
 * Picks and shapes the blow for an impact of weight `p` (0 a touch, about 1.4 a huge one). One impact is one blow. So that it is never
 * heard as "that sound again": none of the last three is used, and speed, length, edge, ring, colour and side are all drawn afresh.
 * Heavier hits are slower, deeper, longer and brighter.
 */
export function strike(p: number, rand: () => number, recent: readonly Hit[]): Strike {
  const heavy = clamp01(p), free = STRIKES.filter((n) => !recent.slice(-3).includes(n));
  // light hits lean to the short blows, heavy ones to the long
  const odds = free.map((n) => 0.25 + (HITS[n].secs > 0.45 ? heavy : 1 - heavy));
  let roll = rand() * odds.reduce((t, v) => t + v, 0), k = 0;
  while (k < free.length - 1 && roll >= odds[k]) roll -= odds[k++];
  const name = free[k], rate = Math.max(0.66, Math.min(1.32, (1.18 - 0.34 * heavy) * (0.85 + 0.3 * rand())));
  const share = p < 0.4 ? 0.3 + 0.35 * rand() : p < 0.8 ? 0.55 + 0.45 * rand() : 0.85 + 0.15 * rand(); // a tap is cut short, a wreck rings out
  return {
    name, rate, length: Math.max(0.14, (HITS[name].secs / rate) * share), gain: 0.3 + 0.7 * Math.min(1.2, p), attack: 0.002 + 0.012 * rand() ** 2,
    ring: 550 * 2 ** (1.8 * rand()), bright: 9 * rand(), top: 2400 + 1600 * heavy + 1100 * rand(), pan: 0.5 * (rand() - 0.5),
  };
}

/** The concrete under a wall hit of weight `p`: a touch is a short grit, a big one crumbles all the way out. */
export function crumble(p: number, rand: () => number) {
  const name: keyof typeof CONCRETE = rand() < 0.3 + 0.5 * clamp01(p) ? 'slab' : 'rubble', rate = 0.78 + 0.36 * rand();
  const share = p < 0.4 ? 0.2 + 0.2 * rand() : p < 0.8 ? 0.4 + 0.35 * rand() : 0.8 + 0.2 * rand();
  return { name, rate, length: Math.max(0.14, (CONCRETE[name].secs / rate) * share), gain: 0.25 + 0.65 * Math.min(1.2, p), top: 2200 + 1800 * clamp01(p) + 900 * rand(), pan: 0.4 * (rand() - 0.5) };
}

export function createHits(ctx: BaseAudioContext, out: AudioNode) {
  let buffer: AudioBuffer | null = null;
  const recent: Hit[] = [];
  return {
    get ready() { return buffer !== null; },
    load(b: AudioBuffer) { buffer = b; },
    play(p: number, level: number, now: number, wall = false) {
      if (!buffer || p < 0.08) return;
      if (wall) { // starts on the very same instant as the blow, so the two are heard as one
        const c = crumble(p, Math.random), src = ctx.createBufferSource(), top = ctx.createBiquadFilter(), g = ctx.createGain(), place = ctx.createStereoPanner(), peak = c.gain * level * CONCRETE_LEVEL;
        src.buffer = buffer; src.playbackRate.value = c.rate; top.type = 'lowpass'; top.frequency.value = c.top; top.Q.value = 0.4; place.pan.value = c.pan;
        g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(peak, now + 0.004); g.gain.setValueAtTime(peak, now + c.length * 0.4); g.gain.exponentialRampToValueAtTime(peak * 0.02, now + c.length); g.gain.linearRampToValueAtTime(0, now + c.length + 0.02);
        src.connect(top); top.connect(g); g.connect(place); place.connect(out);
        src.start(now, CONCRETE[c.name].at, CONCRETE[c.name].secs); src.stop(now + c.length + 0.04);
      }
      const h = strike(p, Math.random, recent); recent.push(h.name); if (recent.length > 3) recent.shift();
      const src = ctx.createBufferSource(), ring = ctx.createBiquadFilter(), top = ctx.createBiquadFilter(), g = ctx.createGain(), place = ctx.createStereoPanner();
      src.buffer = buffer; src.playbackRate.value = h.rate; ring.type = 'peaking'; ring.frequency.value = h.ring; ring.Q.value = 1; ring.gain.value = h.bright; top.type = 'lowpass'; top.frequency.value = h.top; top.Q.value = 0.4; place.pan.value = h.pan;
      const peak = h.gain * level * HIT_LEVEL * (wall ? 0.75 : 1); // room for the concrete beside it
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(peak, now + h.attack); g.gain.setValueAtTime(peak, now + h.length * 0.45); g.gain.exponentialRampToValueAtTime(peak * 0.02, now + h.length); g.gain.linearRampToValueAtTime(0, now + h.length + 0.02);
      src.connect(ring); ring.connect(top); top.connect(g); g.connect(place); place.connect(out);
      src.start(now, HITS[h.name].at, HITS[h.name].secs); src.stop(now + h.length + 0.04);
    },
  };
}
const HIT_LEVEL = 2.5;
const CONCRETE_LEVEL = 1.7;

/** The crew at work: the toolbox recording, slowed so the tools sound heavy, from a different moment each stop. */
export function createPitTools(ctx: BaseAudioContext, out: AudioNode) {
  const soft = ctx.createBiquadFilter(), top = ctx.createBiquadFilter(); soft.type = 'highshelf'; soft.frequency.value = 2200; soft.gain.value = -8; top.type = 'lowpass'; top.frequency.value = 3600; top.Q.value = 0.4; soft.connect(top); top.connect(out);
  const STARTS = [0.05, 1.7, 4.4, 6.7]; // where something is happening, so a short stop is never silent
  let buffer: AudioBuffer | null = null, running: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  return {
    get ready() { return buffer !== null; },
    load(b: AudioBuffer) { buffer = b; },
    set(working: boolean, now: number) {
      if (working && !running && buffer) {
        const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; src.playbackRate.value = 0.8;
        g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(TOOL_LEVEL, now + 0.12); src.connect(g); g.connect(soft); src.start(now, STARTS[Math.floor(Math.random() * STARTS.length)]); running = { src, g };
      } else if (!working && running) { running.g.gain.setTargetAtTime(0, now, 0.35); running.src.stop(now + 2); running = null; } // fades out as the car pulls away
    },
  };
}
const TOOL_LEVEL = 2.4;
