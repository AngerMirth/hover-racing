/**
 * How someone feels about the player, and what they remember. Six feelings kept apart, each 0..100, and a list of specific things that happened.
 * The numbers are never shown: the player sees behaviour, words and the notebook (design handoff §15).
 * Stage 1 of the relationship system: only the childhood rival has a bond.
 */
import { currentSeason } from './advance.ts';
import type { World } from './types.ts';

export type Feeling = 'friendship' | 'respect' | 'trust' | 'rivalry' | 'attraction' | 'resentment';
export type Feel = Record<Feeling, number>;
export type Shift = Partial<Feel>;
/** who was to blame, as judged from what happened on track (race/judge.ts) */
export type Blame = 'you' | 'them' | 'unsure' | 'none';
export type MemoryKind = 'intro' | 'contact' | 'cleanFight' | 'youBeat' | 'theyBeat' | 'hungUp' | 'ignored' | 'apology' | 'insult' | 'kind';
export interface Memory {
  id: number; kind: MemoryKind; season: number; round: string; circuit: string; fault: Blame;
  heavy?: true; spun?: true; wall?: true;
  /** what became of it: an apology settles a grievance but never erases it */
  settled?: 'apology' | 'argued' | 'ignored';
}
export interface Bond {
  feel: Feel; memories: Memory[];
  /** every exchange already used, so that nothing is ever said twice */
  said: string[];
  next: number;
  /** they are ringing: which exchange, and about which memory */
  call?: { script: string; memory?: number };
  /** the gap between races in which the two of you last spoke (one conversation a gap) */
  talked?: string;
  /** the last thing they said to you */
  last?: string;
}

/** The childhood rival at the start of a career: the opening race is already between you, and they blame you for it. */
export function newBond(season = 1): Bond {
  return { feel: { friendship: 22, respect: 40, trust: 25, rivalry: 62, attraction: 8, resentment: 42 }, memories: [{ id: 1, kind: 'intro', season, round: 'The rural league', circuit: 'the back-country road', fault: 'unsure', heavy: true }], said: [], next: 2 };
}
export function bondOf(w: World, driverId: string): Bond {
  return ((w.bonds ??= {})[driverId] ??= newBond(currentSeason(w).year));
}
/** which gap between races this is */
export const gapOf = (w: World) => { const s = currentSeason(w); return `${s.year}:${s.next}`; };

const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
/** A childhood rival is never indifferent: there is a floor under the rivalry. */
const FLOOR: Shift = { rivalry: 40 };
export function shift(b: Bond, s: Shift) {
  for (const k of Object.keys(s) as Feeling[]) b.feel[k] = clamp(b.feel[k] + s[k]!, FLOOR[k] ?? 0);
}

/** what an event does to the feelings of a proud, hot-headed person */
export function weigh(m: Pick<Memory, 'kind' | 'fault' | 'heavy' | 'spun' | 'wall'>): Shift {
  if (m.kind === 'cleanFight') return { respect: 9, rivalry: 6, friendship: 4, trust: 6, resentment: -4 };
  if (m.kind === 'youBeat') return { rivalry: 4, respect: 2, resentment: 2 };
  if (m.kind === 'theyBeat') return { rivalry: 2, resentment: -4 };
  if (m.kind === 'ignored') return { resentment: 6, friendship: -3 };
  if (m.kind !== 'contact') return {};
  const big = m.heavy || m.spun || m.wall, extra = (m.spun ? 5 : 0) + (m.wall ? 5 : 0);
  if (m.fault === 'you') return big ? { resentment: 16 + extra, rivalry: 8, trust: -14, respect: -4, friendship: -8 } : { resentment: 8, trust: -6 };
  if (m.fault === 'them') return big ? { rivalry: 6, trust: -3 } : {};
  return big ? { resentment: 8 + extra / 2, rivalry: 6, trust: -5 } : { resentment: 3, rivalry: 2 };
}
/** adds a memory, lets it sink in, and returns it */
export function remember(b: Bond, m: Omit<Memory, 'id'>): Memory {
  const mem = { ...m, id: b.next++ };
  b.memories.push(mem); shift(b, weigh(mem));
  // the oldest small things fade; the ones that hurt stay
  while (b.memories.length > 30) { const at = b.memories.findIndex((x) => !x.heavy && x.kind !== 'intro'); b.memories.splice(Math.max(0, at), 1); }
  return mem;
}

export type Mood = 'bitter' | 'sharp' | 'warm';
export const moodOf = (b: Bond): Mood => (b.feel.resentment >= 55 ? 'bitter' : b.feel.friendship >= 42 && b.feel.resentment < 30 ? 'warm' : 'sharp');

/**
 * How those feelings change the way they race you. `fight` (0..1) is how much they contest every corner; `room` is how much air they leave
 * (1 = as they would anyone). Someone hot-headed who distrusts you closes the door; someone calm gives you a wide berth instead.
 * Feelings change attitude only, never how fast or skilled they are.
 */
export function attitude(b: Bond, aggression: number) {
  const f = b.feel, anger = f.resentment / 100, distrust = clamp((45 - f.trust) / 45, -1, 1), easy = Math.max(0, (f.trust - 50) / 50);
  const fight = aggression >= 0.45 ? clamp(anger * 0.9 + distrust * 0.3 - 0.25, 0, 1) : 0;
  const room = aggression >= 0.45 ? clamp(1 - fight * 0.6 + easy * 0.4, 0.45, 1.45) : clamp(1 + Math.max(0, distrust) * 0.5 + easy * 0.2, 1, 1.5);
  return { regard: clamp(0.35 + (f.friendship - f.resentment) / 150, 0.02, 0.85), respect: clamp(0.5 + (f.respect - 50) / 100, 0.1, 0.9), fight, room };
}

/** where you stand, in words */
export function standing(b: Bond): string[] {
  const f = b.feel, out: string[] = [];
  out.push(f.resentment >= 75 ? 'They hate you.' : f.resentment >= 55 ? 'They are still furious with you.' : f.resentment >= 35 ? 'Something between you still rankles.' : f.resentment >= 18 ? 'The old anger has mostly cooled.' : 'They hold nothing against you.');
  out.push(f.respect >= 68 ? 'They rate you, and it shows.' : f.respect >= 45 ? 'They take your driving seriously.' : f.respect >= 28 ? 'They are not sure you belong here.' : 'They think very little of your driving.');
  out.push(f.trust >= 62 ? 'Wheel to wheel, they trust you.' : f.trust >= 38 ? 'They give you the benefit of the doubt, just.' : f.trust >= 18 ? 'They watch their mirrors around you.' : 'They do not trust you an inch.');
  if (f.friendship >= 55) out.push('Underneath it all, this is your friend.'); else if (f.friendship >= 40) out.push('Now and then it almost feels like the old days.');
  if (f.rivalry >= 80) out.push('Beating you is what gets them out of bed.');
  return out;
}

/** a memory as the notebook tells it */
export function recall(m: Memory): string {
  const where = `${m.round}, ${m.circuit}`;
  const what = m.kind === 'intro' ? 'They crashed trying to pass you, and said it was your doing.'
    : m.kind === 'cleanFight' ? 'You fought each other hard and neither of you touched.'
    : m.kind === 'youBeat' ? 'You finished ahead of them.' : m.kind === 'theyBeat' ? 'They finished ahead of you.'
    : m.kind === 'hungUp' ? 'You hung up on them.' : m.kind === 'ignored' ? 'They rang. You never picked up.'
    : m.kind === 'apology' ? 'An apology passed between you.' : m.kind === 'insult' ? 'Things were said on the phone that will not be forgotten.' : m.kind === 'kind' ? 'You had a decent conversation, for once.'
    : `${m.wall ? (m.fault === 'you' ? 'You put them in the wall.' : m.fault === 'them' ? 'They put you in the wall.' : 'You came together and someone hit the wall.') : m.spun ? (m.fault === 'you' ? 'You spun them round.' : m.fault === 'them' ? 'They spun you round.' : 'You tangled and a car went round.') : m.fault === 'you' ? `You ran into them${m.heavy ? ', hard' : ''}.` : m.fault === 'them' ? `They ran into you${m.heavy ? ', hard' : ''}.` : `You touched${m.heavy ? ', hard' : ''}. Hard to say whose fault.`}`;
  return `${where}: ${what}${m.settled === 'apology' ? ' Since apologised for.' : ''}`;
}
