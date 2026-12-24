/**
 * The living world round the track: crowds in the stands (chatter, cheering, chants, drums, air horns), the pit lane, and out in the
 * country, birds. The cheering is a real recording; everything else is made up here. Everything is kept low in pitch.
 */
export interface Surroundings {
  /** how near the stands are, 0..1, and which side they are on (-1 left, 1 right) */ crowd: number; side: number;
  /** on or beside the pit lane, 0..1 */ pit: number;
  /** a country road: no circuit, no crowd to speak of */ country: boolean;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Where a car is among the stands: how near (0..1) and to which side, from points standing for the people. `right` is the driver's right. */
export function standsNear(spots: { x: number; z: number }[], x: number, z: number, rightX: number, rightZ: number) {
  let total = 0, side = 0;
  for (const s of spots) { const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz), w = 1 / (1 + (d / 45) ** 3); total += w; side += (w * (dx * rightX + dz * rightZ)) / Math.max(12, d); }
  return { crowd: Math.min(1, total / 2), side: total > 0 ? Math.max(-1, Math.min(1, side / total)) : 0 };
}

// ---- voices ----
const VOWELS = { ah: [720, 1150], oh: [500, 860], ey: [480, 1600], uh: [560, 1000] } as const;
/** One person: a buzzing throat through the two resonances of a vowel, added into a stereo loop (it wraps round, so there is no seam). */
function voice(out: Float32Array[], sr: number, at: number, secs: number, pitch: number, vowel: keyof typeof VOWELS, amp: number, pan: number, bend: number, r: () => number) {
  const n = Math.round(secs * sr), len = out[0].length, start = Math.round(at * sr);
  const res = VOWELS[vowel].map((f, i) => { const w = (6.2832 * f * (0.92 + 0.16 * r())) / sr, q = i ? 9 : 7, k = Math.sin(w) / (2 * q), a0 = 1 + k; return { b0: k / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - k) / a0, x1: 0, x2: 0, y1: 0, y2: 0, g: i ? 0.55 : 1 }; });
  const gl = amp * Math.cos((pan + 1) * 0.785), gr = amp * Math.sin((pan + 1) * 0.785), shake = 4 + r() * 3;
  let phase = r();
  for (let i = 0; i < n; i++) {
    const u = i / n, f = pitch * (1 + bend * Math.sin(u * 3.1416) + 0.025 * Math.sin((6.2832 * shake * i) / sr));
    phase += f / sr; if (phase >= 1) phase -= 1;
    const x = 2 * phase - 1 + (r() - 0.5) * 0.5; // a little breath in it
    let y = 0;
    for (const s of res) { const v = s.b0 * (x - s.x2) - s.a1 * s.y1 - s.a2 * s.y2; s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = v; y += v * s.g; }
    y *= Math.min(1, u / 0.18) * Math.min(1, (1 - u) / 0.35);
    const k = (start + i) % len; out[0][k] += y * gl; out[1][k] += y * gr;
  }
}

type Kind = 'ooh' | 'clap';
const made = new Map<string, AudioBuffer>();

/** Where the parts of the recording (assets/sound/crowd.mp3) lie, in seconds: the full roar, and the calmer cheering after it. */
export const TAKES = { full: [1.1, 8.6], steady: [9.4, 15.1], roar: [0, 10] } as const;
/** A stretch of the recording made to go round for ever, its end faded into its start, with another part of the same stretch in the other ear. */
export function looped(src: Float32Array, sr: number, from: number, to: number, fade = 1) {
  const seg = src.subarray(Math.round(from * sr), Math.round(to * sr)), x = Math.round(fade * sr), n = seg.length - x, one = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = (i / x) * 1.5708; one[i] = i < x ? seg[n + i] * Math.cos(u) + seg[i] * Math.sin(u) : seg[i]; }
  const other = new Float32Array(n); for (let i = 0; i < n; i++) other[i] = one[(i + (n >> 1)) % n];
  return [one, other];
}
/** The loops and the one great eruption, cut from the recording and set to the same loudness. */
function takes(ctx: BaseAudioContext, rec: AudioBuffer) {
  const sr = rec.sampleRate, src = rec.getChannelData(0), key = `rec@${sr}`;
  const have = (k: string) => made.get(`${k}-${key}`);
  if (!have('full')) {
    const loud = (d: Float32Array) => Math.sqrt(d.reduce((t, v) => t + v * v, 0) / (d.length || 1));
    for (const k of ['full', 'steady'] as const) {
      const ears = looped(src, sr, TAKES[k][0], TAKES[k][1]), scale = 0.16 / (loud(ears[0]) || 1), buf = ctx.createBuffer(2, ears[0].length, sr);
      ears.forEach((d, c) => { const out = buf.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] = d[i] * scale; }); made.set(`${k}-${key}`, buf);
    }
    // the eruption keeps its own build and dies away on its own
    const [from, to] = TAKES.roar, cut = src.subarray(Math.round(from * sr), Math.min(src.length, Math.round(to * sr))), buf = ctx.createBuffer(1, cut.length, sr), out = buf.getChannelData(0);
    const scale = 0.16 / (loud(src.subarray(Math.round(TAKES.full[0] * sr), Math.round(TAKES.full[1] * sr))) || 1), tail = 5 * sr;
    for (let i = 0; i < cut.length; i++) out[i] = cut[i] * scale * Math.min(1, (cut.length - i) / tail);
    made.set(`roar-${key}`, buf);
  }
  return { full: have('full')!, steady: have('steady')!, roar: have('roar')! };
}
function crowdBuffer(ctx: BaseAudioContext, kind: Kind) {
  const sr = ctx.sampleRate, key = `${kind}@${sr}`, have = made.get(key); if (have) return have;
  const secs = { ooh: 1.7, clap: 0.12 }[kind], buf = ctx.createBuffer(2, Math.round(secs * sr), sr), d = [buf.getChannelData(0), buf.getChannelData(1)];
  let seed = 7 + kind.length; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  if (kind === 'ooh') for (let i = 0; i < 70; i++) voice(d, sr, r() * 0.18, 0.8 + r() * 0.6, 170 + r() * 200, 'oh', 0.4 + r() * 0.6, r() * 2 - 1, -0.05 - r() * 0.2, r);
  if (kind === 'clap') for (let i = 0; i < 40; i++) { const at = Math.round(r() * r() * 0.05 * sr), c = r() < 0.5 ? 0 : 1; let soft = 0; for (let k = 0; k < sr * 0.03; k++) { soft += ((r() * 2 - 1) - soft) * 0.25; const j = at + k; if (j < d[0].length) { const v = soft * Math.exp(-k / (sr * 0.006)); d[c][j] += v; d[1 - c][j] += v * 0.4; } } }
  // spread the people out: what differs between the ears is turned up, so a stand is a wall of them and not a huddle
  for (let i = 0; i < d[0].length; i++) { const mid = (d[0][i] + d[1][i]) / 2, side = (d[0][i] - d[1][i]) * 0.8; d[0][i] = mid + side; d[1][i] = mid - side; }
  // the same loudness for each, so the mix is set in one place
  let sum = 0, peak = 0; for (const ch of d) for (let i = 0; i < ch.length; i++) { sum += ch[i] * ch[i]; peak = Math.max(peak, Math.abs(ch[i])); }
  const scale = Math.min(0.95 / (peak || 1), 0.16 / (Math.sqrt(sum / (2 * d[0].length)) || 1)); for (const ch of d) for (let i = 0; i < ch.length; i++) ch[i] *= scale;
  made.set(key, buf);
  return buf;
}

const WIN_LEVEL = 1.1;

export function createAmbience(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer) {
  const node = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const all = node(0.42, out); // under the cars: the world is around them, not on top
  // the near stands lean to their side without being squeezed into it: each ear keeps its own crowd, one just quieter
  // everything made by the people in the stands goes through here, and dies away softly as they are left behind, whatever is still playing
  const stand = node(1, all);
  const place = ctx.createGain(), split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2); place.channelCount = 2; place.channelCountMode = 'explicit'; place.connect(split); join.connect(stand);
  const ears = [0, 1].map((c) => { const g = ctx.createGain(); split.connect(g, c); g.connect(join, 0, c); return g; });
  const spot = (x: number, to: AudioNode = all) => { const p = ctx.createStereoPanner(); p.pan.value = x; p.connect(to); return p; }; // one thing, somewhere out there
  /** a level of its own for something that goes round, and the way to start it going (now, or when the recording arrives) */
  const bed = (to: AudioNode, offset = 0, rate = 1, type?: BiquadFilterType, freq = 1000) => {
    const g = node(0, to);
    return { g, play(buffer: AudioBuffer) {
      const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.playbackRate.value = rate;
      if (type) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; src.connect(f); f.connect(g); } else src.connect(g);
      src.start(0, offset % buffer.duration);
    } };
  };
  const murmur = bed(place, 0, 1, 'lowpass', 5000), cheerA = bed(place, 0, 1, 'lowpass', 5000), cheerB = bed(place, 2.6, 0.93, 'lowpass', 4000);
  const clapping = bed(place, 0, 1, 'lowpass', 4200); // hands and whistling among the cheering
  let cheering: AudioBuffer | null = null;
  const far = bed(all, 1.7, 0.82, 'lowpass', 1100); // the whole circuit, round the hill and back
  let roar: AudioBuffer | null = null;
  const breeze = [-0.9, 0.9].map((x, i) => { const b = bed(spot(x), 0.7 + i * 0.6, 0.5, 'lowpass', 380); b.play(noise); return b.g; }); // one at each ear

  const once = (buffer: AudioBuffer, when: number, level: number, rate = 1, to: AudioNode = place) => { const src = ctx.createBufferSource(); src.buffer = buffer; src.playbackRate.value = rate; src.connect(node(level, to)); src.start(when); };
  /** a shaped note: horns, drums, birds, clanks */
  function note(when: number, type: OscillatorType, f0: number, f1: number, peak: number, attack: number, dur: number, cut: number, to: AudioNode) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = node(0, to); o.type = type; f.type = 'lowpass'; f.frequency.value = cut;
    o.frequency.setValueAtTime(f0, when); o.frequency.exponentialRampToValueAtTime(f1, when + dur);
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(peak, when + attack); g.gain.setValueAtTime(peak, when + Math.max(attack, dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
    o.connect(f); f.connect(g); o.start(when); o.stop(when + dur + 0.02);
  }
  function hiss(when: number, freq: number, peak: number, dur: number) {
    const to = spot(Math.random() * 1.8 - 0.9); // a tool or an air line somewhere along the lane
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; const f = ctx.createBiquadFilter(), g = node(0, to); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(peak, when + 0.04); g.gain.exponentialRampToValueAtTime(0.0006, when + dur); src.connect(f); f.connect(g); src.start(when, Math.random()); src.stop(when + dur + 0.05);
  }
  /** an air horn: two flat notes together, once or twice */
  function horn(when: number, level: number) {
    const base = 196 + Math.random() * 60, blasts = Math.random() < 0.5 ? 1 : 2, from = spot((Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6), stand);
    for (let i = 0; i < blasts; i++) for (const k of [1, 1.19]) note(when + i * 0.42, 'sawtooth', base * k, base * k * 0.98, 0.24 * level, 0.03, i ? 0.7 : 0.34, 1500, from);
  }
  /** the stands keeping time: claps or drums, sometimes with a shout at the end */
  function chant(when: number, level: number) {
    const beats = Math.random() < 0.5 ? [0, 0.46, 0.92, 1.15, 1.38] : [0, 0.4, 0.8, 1.6, 2.0, 2.4], drums = Math.random() < 0.5, bars = 2 + Math.floor(Math.random() * 2), span = beats[beats.length - 1] + 0.62;
    for (let n = 0; n < bars; n++) {
      for (const b of beats) { const t = when + n * span + b; if (drums) note(t, 'sine', 95, 52, 0.3 * level, 0.008, 0.26, 400, place); once(crowdBuffer(ctx, 'clap'), t + 0.004, (drums ? 0.28 : 0.6) * level, 0.9 + Math.random() * 0.2); }
    }
  }

  let bump = 0, excited = 0, nextChant = 0, nextHorn = 0, nextPit = 0, nextBird = 0, opened = false, stands = 0;
  return {
    /** the cheering has arrived */
    recording(buffer: AudioBuffer) {
      const t = takes(ctx, buffer); roar = t.roar;
      murmur.play(t.steady); far.play(t.steady); cheerA.play(t.full); cheerB.play(t.full);
    },
    /** the applause has arrived: made to go round for ever, each ear keeping its own side, and set to the loudness of the rest */
    applause(buffer: AudioBuffer) {
      const sr = buffer.sampleRate, ears = [0, 1].map((c) => looped(buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)), sr, 0, buffer.duration)[0]);
      const scale = 0.16 / (Math.sqrt(ears[0].reduce((t, v) => t + v * v, 0) / ears[0].length) || 1), loop = ctx.createBuffer(2, ears[0].length, sr);
      ears.forEach((d, c) => { const o = loop.getChannelData(c); for (let i = 0; i < d.length; i++) o[i] = d[i] * scale; });
      clapping.play(loop);
    },
    winning(buffer: AudioBuffer) { cheering = buffer; },
    /** the whole place up for the winner */
    win() { if (cheering) once(cheering, ctx.currentTime + 0.25, WIN_LEVEL, 0.97 + 0.06 * Math.random(), stand); },
    update(s: Surroundings, speed: number, grid: boolean, now: number, dt: number) {
      const here = s.country ? 0 : s.crowd;
      // the grid is when they are loudest; after that they rise as cars come past, and jump at anything worth seeing
      const want = Math.max(grid ? 0.45 + 0.55 * here : here * (0.3 + 0.5 * smooth(speed, 10, 55)), bump);
      excited += (want - excited) * (1 - Math.exp(-(want > excited ? 3.5 : 0.9) * dt)); bump *= Math.exp(-0.45 * dt);
      const reach = s.country ? 0 : Math.max(here, grid ? 0.7 : 0, bump * 0.6);
      const lean = s.side * 0.7 * (1 - bump * 0.6);
      ears[0].gain.setTargetAtTime(1 - Math.max(0, lean), now, 0.15); ears[1].gain.setTargetAtTime(1 + Math.min(0, lean), now, 0.15);
      stands = reach;
      const nearby = s.country ? 0 : grid ? 1 : smooth(s.crowd, 0.04, 0.5);
      stand.gain.setTargetAtTime(nearby, now, 0.7);
      murmur.g.gain.setTargetAtTime(0.55 * reach, now, 0.3);
      clapping.g.gain.setTargetAtTime(reach * (0.35 + 0.5 * excited), now, 0.4);
      cheerA.g.gain.setTargetAtTime(0.85 * excited * excited * (s.country ? 0 : 1), now, 0.12);
      cheerB.g.gain.setTargetAtTime(0.6 * excited * excited * (s.country ? 0 : 1), now, 0.2);
      far.g.gain.setTargetAtTime(s.country ? 0 : 0.04 + (0.05 + 0.1 * excited) * nearby, now, 0.7); // only a faint murmur is left out on the far side
      for (const b of breeze) b.gain.setTargetAtTime(s.country ? 0.07 : 0.025, now, 0.6);
      if (grid && !opened) { opened = true; horn(now + 0.1, 1); horn(now + 0.9, 0.7); chant(now + 0.3, 0.9); nextChant = now + 7; nextHorn = now + 3; }
      if (!grid) opened = false;
      if (reach > 0.45 && now >= nextChant) { nextChant = now + 8 + Math.random() * 10; chant(now + 0.1, reach * (grid ? 1 : 0.7)); }
      if (reach > 0.3 && now >= nextHorn) { nextHorn = now + 3 + Math.random() * (grid ? 3 : 11); horn(now + 0.05, reach * (0.5 + 0.5 * Math.random())); }
      // the pit lane: air lines and tools
      if (s.pit > 0 && now >= nextPit) {
        nextPit = now + 0.35 + Math.random() * 1.4;
        if (Math.random() < 0.5) hiss(now, 700 + Math.random() * 600, 0.09 * s.pit, 0.25 + Math.random() * 0.5);
        else { const f = 240 + Math.random() * 220, bench = spot(Math.random() * 1.8 - 0.9); for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) { note(now + i * 0.11, 'triangle', f, f * 0.96, 0.05 * s.pit, 0.003, 0.14, 1600, bench); note(now + i * 0.11, 'sine', f * 2.76, f * 2.7, 0.018 * s.pit, 0.003, 0.09, 2400, bench); } }
      }
      // out in the country: doves and crows, fainter the faster the world is going by
      if (s.country && now >= nextBird) {
        nextBird = now + 1.2 + Math.random() * 4; const level = 1 - 0.65 * smooth(speed, 8, 45), where = spot(Math.random() * 1.8 - 0.9);
        if (Math.random() < 0.55) { const f = 400 + Math.random() * 90; [[0, 0.22], [0.3, 0.5], [0.95, 0.24]].forEach(([at, len]) => note(now + at, 'sine', f, f * 0.9, 0.07 * level, 0.06, len, 900, where)); }
        else for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) note(now + i * 0.38, 'sawtooth', 620, 480, 0.04 * level, 0.04, 0.26, 1100, where);
      }
    },
    /** something worth shouting about: 1 is a start or a finish */
    cheer(strength: number) {
      bump = Math.max(bump, clamp01(strength));
      if (strength <= 0.8) return;
      horn(ctx.currentTime + 0.2, 1); horn(ctx.currentTime + 0.8, 0.8);
      // the whole place going up: two halves of the stand, a hair apart so it is all around
      if (roar) [1, 0.95].forEach((rate, i) => { const side = spot(i ? 0.8 : -0.8, stand); once(roar!, ctx.currentTime, 0.55 * (0.5 + 0.5 * stands), rate, side); });
    },
    /** the whole stand drawing breath at a hit */
    gasp(level: number) { if (level > 0.02) once(crowdBuffer(ctx, 'ooh'), ctx.currentTime + 0.12, 0.9 * clamp01(level)); },
  };
}
