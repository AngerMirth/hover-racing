/**
 * Your car's engine, made from a recording of a race car: three short loops (cut by scripts/engine-loops.py), slid up and down in pitch and
 * faded between as the revs climb. Nothing here goes higher than the recording's own cruising note.
 */
export const LOOPS = { low: { at: 0.1, secs: 1.98789, note: 269 }, mid: { at: 2.28789, secs: 2.16871, note: 470 }, high: { at: 4.6566, secs: 1.27245, note: 540 } } as const;
type Loop = keyof typeof LOOPS;
const NAMES = Object.keys(LOOPS) as Loop[];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TOP_NOTE = 500;

/** The note (Hz) the engine sings at these revs: a deep burble at idle, the racing note at the top. A big block sits a little lower. */
export const engineNote = (rpm: number, muscle: number) => Math.min(TOP_NOTE, (140 + 400 * clamp01((rpm - 0.14) / 0.86) ** 0.9) * (1 - 0.1 * muscle));
/** How much of each loop is heard at a note, by power. The top one arrives as the car gets into its high range. */
export function engineMix(note: number): Record<Loop, number> {
  const up = smooth(note, 210, 320), top = smooth(note, 340, 440);
  return { low: Math.sqrt(1 - up), mid: Math.sqrt(up * (1 - 0.75 * top)), high: Math.sqrt(up * 0.75 * top) };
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
