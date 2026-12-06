import { hash } from './life.ts';

/**
 * The scene director: every time the workshop opens it draws a fresh "visit" from a seed: where the props are, how high the door sits,
 * and which minor events will happen this time. Purely presentational; nothing here touches the game state.
 */
export type EventKind = 'drawer' | 'worker' | 'birds' | 'flicker' | 'gust' | 'tidybot' | 'door';
export const EVENTS: Record<EventKind, { period: number; dur: number; key: number }> = {
  drawer: { period: 23, dur: 6, key: 1 }, worker: { period: 31, dur: 9, key: 2 }, birds: { period: 27, dur: 7, key: 3 }, flicker: { period: 19, dur: 2.4, key: 4 },
  gust: { period: 37, dur: 6, key: 5 }, tidybot: { period: 41, dur: 16, key: 6 }, door: { period: 53, dur: 11, key: 7 },
};
const KINDS = Object.keys(EVENTS) as EventKind[];

export interface Visit {
  seed: number;
  /** vertical offset of the roller door's slats (negative = more open) */
  door: number;
  clouds: { o: number; y: number; s: number }[];
  spanners: boolean[];
  note: { x: number; y: number; c: string; r: number } | null;
  clock: boolean; cat: boolean; mug: boolean;
  emitters: number; teus: boolean[];
  floor: 'bucket' | 'crate' | 'coil' | 'none'; floorX: number;
  cable: 0 | 1 | 2;
  /** horizontal shift of the mechanic's standing spot */
  personX: number;
  active: EventKind[]; spotlight: EventKind; first: number; flickerLamp: number;
  /** seconds between hover racers passing the door */
  flyEvery: number;
}

function rng(seed: number) { let n = seed | 0; return () => hash((n = (n + 1) | 0) * 7 + 3); }

export function makeVisit(seed: number): Visit {
  const r = rng(seed), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];
  const kinds = [...KINDS].sort(() => r() - 0.5), active = kinds.slice(0, 3 + (r() < 0.5 ? 1 : 0)), spotlight = active[0];
  return {
    seed, door: Math.round(-10 + r() * 80),
    clouds: Array.from({ length: 2 + Math.floor(r() * 4) }, () => ({ o: Math.round(r() * 540), y: Math.round(272 + r() * 62), s: 5 + r() * 8 })),
    spanners: [0, 1, 2, 3].map(() => r() < 0.8),
    note: r() < 0.6 ? { x: 1000 + Math.round(r() * 180), y: 196 + Math.round(r() * 110), c: pick(['#ffe36a', '#ff9bc4', '#9be7ff', '#b6f08a']), r: -8 + r() * 16 } : null,
    clock: r() < 0.85, cat: r() < 0.55, mug: r() < 0.75,
    emitters: 1 + Math.floor(r() * 3), teus: [0, 1, 2, 3, 4].map((i) => i < 2 || r() < 0.7),
    floor: pick(['bucket', 'crate', 'coil', 'none'] as const), floorX: Math.round(905 + r() * 120),
    cable: pick([0, 1, 2] as const), personX: Math.round(-30 + r() * 60),
    active, spotlight, first: 1.2 + r() * 2.8, flickerLamp: r() < 0.5 ? 0 : 1,
    flyEvery: 9 + Math.round(r() * 9),
  };
}
