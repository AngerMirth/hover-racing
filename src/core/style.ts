// Who each driver is on the road: what they are after, and the habits that come with them. Drawn once from the driver's own id and persona,
// so it is the same all career and needs nothing saved. None of it makes a driver faster over a season: each habit pays in one place and costs in another.
import type { DriverProfile } from './types.ts';

/** What a driver races for. */
export type Outlook = 'hunter' | 'earner' | 'showman' | 'teamman' | 'survivor' | 'racer';
export interface Style {
  outlook: Outlook;
  /** -1 brakes early and smooth .. 1 brakes late and ragged */ late: number;
  /** -1 at home in slow corners .. 1 at home in fast ones */ sweep: number;
  /** -1 flies early and fades .. 1 comes on strong at the end */ finisher: number;
  /** -1 cracks with a car behind .. 1 raises their game */ nerve: number;
  /** -1 slow off the line .. 1 a rocket */ launch: number;
  /** -1 sits on your tail .. 1 leaves room */ room: number;
  /** 0..1 how hard they defend */ block: number;
  /** -1 a race-day driver .. 1 a qualifying specialist */ quali: number;
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const roll = (id: string, what: string) => (hash(`${what}:${id}`) % 100000) / 100000;
const cache = new Map<string, Style>();
/** No habits at all: the reference driver every pace is measured against. */
const PLAIN_STYLE: Style = { outlook: 'racer', late: 0, sweep: 0, finisher: 0, nerve: 0, launch: 0, room: 0, block: 0.4, quali: 0 };
export function styleOf(d: DriverProfile): Style {
  if (d.id === 'par' || d.id === 'player') return PLAIN_STYLE; // your own car, when the AI drives it, has no habits of its own
  const a = d.persona.aggression, c = d.persona.discipline, key = `${d.id}|${a}|${c}`, hit = cache.get(key); if (hit) return hit;
  const r = (what: string) => roll(d.id, what), lean = (what: string, toward = 0) => Math.max(-1, Math.min(1, r(what) * 2 - 1 + toward));
  // outlook follows temperament, loosely: a hot head is likelier to hunt or show off, a careful driver to earn, survive or serve the team
  const weights: [Outlook, number][] = [['hunter', 0.4 + a * 1.4], ['showman', 0.15 + a * 1.3 * (1.2 - c)], ['earner', 0.3 + c * 1.1 * (1.2 - a)], ['teamman', 0.2 + c * 0.7], ['survivor', 0.15 + (1 - a) * 0.8], ['racer', 0.8]];
  let pick = r('outlook') * weights.reduce((s, w) => s + w[1], 0), outlook: Outlook = 'racer';
  for (const [o, w] of weights) { pick -= w; if (pick <= 0) { outlook = o; break; } }
  const s: Style = {
    outlook, late: lean('late', (a - 0.55) * 0.9), sweep: lean('sweep'), finisher: lean('finisher', (c - 0.55) * 0.8), nerve: lean('nerve', (c - 0.55) * 0.7), launch: lean('launch'),
    room: lean('room', (0.55 - a) * 1.4), block: Math.max(0, Math.min(1, r('block') * 0.9 + (a - 0.55) * 0.8 + 0.05)), quali: lean('quali'),
  };
  cache.set(key, s); return s;
}
