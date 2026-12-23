import type { SaveGame } from '../core/types.ts';
import { newAssets, runningPerRace, type Access, type Assets } from '../core/parts.ts';
import { DEFAULT_CONFIG, leagueOf } from './config.ts';
import { playerLeague } from './advance.ts';
import { configOf } from './advance.ts';

/** what the team may buy: the league it races in, the makers sponsoring it, and the testing switch */
export function accessOf(save: SaveGame): Access {
  const id = save.world ? playerLeague(save.world) : save.career.league, lg = DEFAULT_CONFIG.leagues.find((l) => l.id === id) ?? leagueOf(DEFAULT_CONFIG, 'feeder');
  return { lvl: Math.max(0, 4 - lg.tier), sponsors: save.sponsors ?? [], all: save.unlockAll };
}

/** a save always carries assets: older saves get them seeded from the current car */
export function ensureAssets(save: SaveGame): Assets {
  if (!save.assets) {
    save.assets = newAssets(save.career.team.entries[0].build);
    // terms already finished before the parts system existed are not billed retroactively
    for (const s of save.world?.seasons ?? []) for (const t of configOf(save.world!, s).terms) if (t.rounds.every((r) => s.results[r])) save.assets.charged.push(`${s.year}:${t.id}`);
  }
  return save.assets;
}

/**
 * The quarterly finance tick: every completed term not yet charged bills the car's running costs (emitter and TEU replacements spread over their life, engine servicing kits),
 * for every round in the term, at the car's current spec. Idempotent: each term is charged once. A forfeited round still costs (the team prepared the car).
 * Returns the number of terms charged. There is no income yet, so cash can go negative; nothing happens when it does.
 */
export function settleTerms(save: SaveGame): number {
  const w = save.world; if (!w) return 0;
  const a = ensureAssets(save), b = save.career.team.entries[0].build, per = runningPerRace(b);
  let n = 0;
  for (const s of w.seasons) {
    const c = configOf(w, s);
    for (const t of c.terms) {
      const key = `${s.year}:${t.id}`;
      if (a.charged.includes(key) || !t.rounds.every((r) => s.results[r])) continue;
      const amount = per * t.rounds.length; a.cash -= amount; a.charged.push(key); n++;
      a.ledger.push({ day: w.day, text: `Season ${s.year} ${t.name}: running costs (${t.rounds.length} races)`, amount: -amount, kind: 'running' });
      // damage repairs are one line per race (not per stop), billed with the same quarterly tick
      for (const r of t.rounds) { const rep = a.repairs?.[`${s.year}:${r}`] ?? 0; if (rep > 0) { a.cash -= rep; a.ledger.push({ day: w.day, text: `Season ${s.year} ${c.calendar.find((x) => x.id === r)?.name ?? r}: repairs`, amount: -rep, kind: 'repair' }); } }
    }
  }
  if (a.ledger.length > 60) a.ledger.splice(0, a.ledger.length - 60);
  return n;
}

/** the next quarterly bill: the first term not yet charged, how many of its rounds are done, and what it will cost at the car's current spec */
export function nextBill(save: SaveGame): { name: string; done: number; total: number; estimate: number; repairs: number } | null {
  const w = save.world; if (!w) return null; const a = ensureAssets(save), per = runningPerRace(save.career.team.entries[0].build);
  for (const s of w.seasons) for (const t of configOf(w, s).terms) { if (a.charged.includes(`${s.year}:${t.id}`)) continue; { const rep = t.rounds.reduce((x, r) => x + (a.repairs?.[`${s.year}:${r}`] ?? 0), 0); return { name: `Season ${s.year} ${t.name}`, done: t.rounds.filter((r) => s.results[r]).length, total: t.rounds.length, estimate: per * t.rounds.length + rep, repairs: rep }; } }
  return null;
}

/** record what a race's repairs cost (pit stops plus the workshop afterwards): kept per race, billed at the quarterly tick */
export function addRepairs(save: SaveGame, year: number, roundId: string, cost: number) { const a = ensureAssets(save); a.repairs ??= {}; a.repairs[`${year}:${roundId}`] = (a.repairs[`${year}:${roundId}`] ?? 0) + Math.round(cost); }
