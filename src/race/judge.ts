/**
 * Who caused a contact. Relationships are only as good as this: blaming the player for a hit they did not cause would poison everything built on it,
 * so whenever the picture is not clear the answer is "unsure".
 */
import type { RaceEvent } from '../core/types.ts';
import { HEAVY } from '../world/rival.ts';

export interface Verdict { /** the car at fault, or null when it cannot be said */ fault: string | null; how: 'rear' | 'side' | 'dive' | 'loose' | 'rub' | 'unsure' }
/** below this closing speed (m/s) it is a rub, and nobody's fault */
export const RUB_POWER = 4;

export function judge(e: RaceEvent, events: readonly RaceEvent[] = []): Verdict {
  const s = e.snap, [a, b] = e.cars;
  if (!s || Number(e.detail) < RUB_POWER) return { fault: null, how: 'rub' };
  if (s.loose[0] || s.loose[1]) return { fault: null, how: 'loose' };
  const front = s.gap >= 0 ? a : b, inLine = Math.abs(s.gap) > 2.6 && Math.abs(s.side) < 2.2, fi = front === a ? 0 : 1, bi = 1 - fi;
  let v: Verdict = { fault: null, how: 'unsure' };
  if (inLine) {
    if (s.toward[fi] > s.toward[bi] + 1.5) v = { fault: front, how: 'side' }; // the car ahead moved across
    else if (s.v[bi] - s.v[fi] > 0.5) v = { fault: front === a ? b : a, how: 'rear' };
  } else {
    const d = s.toward[0] - s.toward[1];
    if (Math.abs(d) > 1.2) v = { fault: d > 0 ? a : b, how: 'side' };
  }
  // a lunge from behind that ends in contact is on the one who lunged
  if (!v.fault) {
    const lunge = events.find((x) => x.kind === 'dive' && x.time <= e.time && e.time - x.time < 2.2 && e.cars.includes(x.cars[0]) && e.cars.includes(x.cars[1]) && x.cars[0] !== front);
    if (lunge) v = { fault: lunge.cars[0], how: 'dive' };
  }
  return v;
}

export interface Incident { time: number; power: number; heavy: boolean; fault: 'you' | 'them' | 'unsure'; spun: boolean; wall: boolean }
/** Every separate coming-together between two cars in a race: touches within 3 s are one. Blame goes by the first real hit, severity by the worst. */
export function incidents(events: readonly RaceEvent[], me: string, other: string): Incident[] {
  const hits = events.filter((e) => e.kind === 'contact' && e.cars.includes(me) && e.cars.includes(other)), out: Incident[] = [];
  for (let i = 0; i < hits.length;) {
    let j = i + 1; while (j < hits.length && hits[j].time - hits[j - 1].time < 3) j++;
    const group = hits.slice(i, j); i = j;
    const power = Math.max(...group.map((e) => Number(e.detail) || 0)); if (power < RUB_POWER) continue;
    const first = group.find((e) => Number(e.detail) >= RUB_POWER)!, v = judge(first, events), from = group[0].time, to = group[group.length - 1].time + 2.5;
    const after = (kind: string) => events.some((e) => e.kind === kind && (e.cars[0] === me || e.cars[0] === other) && e.time >= from && e.time <= to);
    out.push({ time: from, power, heavy: power >= HEAVY, fault: v.fault === me ? 'you' : v.fault === other ? 'them' : 'unsure', spun: after('spin'), wall: after('wall') });
  }
  return out;
}
/** the one that will be talked about */
export function worst(list: readonly Incident[]) {
  const score = (i: Incident) => i.power + (i.spun ? 8 : 0) + (i.wall ? 8 : 0) + (i.fault === 'unsure' ? 0 : 2);
  return [...list].sort((a, b) => score(b) - score(a))[0] ?? null;
}
