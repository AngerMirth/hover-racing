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
