/**
 * The relationships the player knows about. Words, never meters (design handoff §15). `how` says where the knowledge comes from:
 * public record, the player's own dealings, or something heard. The paddock holds the childhood rival and any grudges (rival.ts).
 */
import { moodOf } from './people.ts';
import type { SaveGame } from '../core/types.ts';
import { leagueOf } from './config.ts';
import { grudgeOf, seatOf } from './rival.ts';
import type { World } from './types.ts';
import { BOND_NAMES, COMPANIES, RIVALRIES, bondLevel, type CompanyId } from './sponsors.ts';
import { REPS } from './reps.ts';

export type How = 'public' | 'yours' | 'rumour';
export type Tone = 'good' | 'bad' | 'plain';
export interface Tie { a: string; b: string; word: string; note: string; how: How; tone: Tone }
export interface TieGroup { id: string; title: string; empty: string; ties: Tie[] }

function paddock(w: World, me: string): Tie[] {
  const league = (id: string) => leagueOf(w.configs[w.configs.length - 1], id);
  const where = (id: string) => {
    const seat = seatOf(w, id), mine = seatOf(w, me);
    if (!seat || !mine) return 'They are without a drive this season.';
    const theirs = league(seat.leagueId);
    if (seat.leagueId === mine.leagueId) return `They drive for ${seat.team.name}, in your league.`;
    return theirs.tier < league(mine.leagueId).tier ? `They are ahead of you, with ${seat.team.name} in ${theirs.name}.` : `They are still in ${theirs.name} with ${seat.team.name}, trying to catch up.`;
  };
  const card = (id: string): Tie => {
    const g = grudgeOf(w, id), b = w.drivers[id].name;
    if (id === w.rivalId) return { a: 'You', b, word: w.bonds?.[id] && moodOf(w.bonds[id]) === 'warm' ? 'Childhood rival · friend' : w.bonds?.[id] && moodOf(w.bonds[id]) === 'bitter' && g < 2 ? 'Childhood rival · bad blood' : ['Childhood rival', 'Childhood rival · bad blood', 'Childhood rival · public feud'][g], note: `You have been trying to beat each other since you were kids. ${where(id)}`, how: g === 2 ? 'public' : 'yours', tone: w.bonds?.[id] && moodOf(w.bonds[id]) === 'warm' ? 'good' : 'bad' };
    return g === 2 ? { a: 'You', b, word: 'Public feud', note: `The whole paddock is talking about your run-ins. ${b} will not give you an inch.`, how: 'public', tone: 'bad' }
      : { a: 'You', b, word: 'Bad blood', note: `Word is ${b} has not forgotten your run-ins, and will have a go at you.`, how: 'rumour', tone: 'bad' };
  };
  const rival = w.rivalId && w.drivers[w.rivalId] ? [w.rivalId] : [];
  return [...rival, ...Object.keys(w.heat ?? {}).filter((id) => id !== w.rivalId && w.drivers[id] && grudgeOf(w, id) > 0).sort((a, b) => w.heat![b] - w.heat![a])].map(card);
}

export function knownTies(save: SaveGame): TieGroup[] {
  const team = save.career.team.name ?? 'Your team', e = save.econ, name = (id: CompanyId) => COMPANIES[id].name, signed = e?.contracts ?? [];
  const ours: Tie[] = [
    { a: 'The owner', b: 'The lead mechanic', word: 'Grandfather and granddaughter', note: 'He owns the team; she runs your garage.', how: 'yours', tone: 'good' },
  ];
  const deals: Tie[] = [
    ...signed.map((c): Tie => {
      const lv = bondLevel(e?.bond[c.company] ?? 0);
      return { a: team, b: name(c.company), word: `${c.role === 'major' ? 'Major' : 'Minor'} sponsor · ${BOND_NAMES[lv - 1]}`, note: `${REPS[c.company].name} speaks for them. ${['A new partnership. They are still making up their minds.', 'They trust the team now.', 'As close as a sponsor gets.'][lv - 1]}`, how: 'yours', tone: lv > 1 ? 'good' : 'plain' };
    }),
    ...(e?.gone ?? []).map((id): Tie => ({ a: team, b: name(id), word: 'Walked out on', note: 'You left their deal. No offers from them until next season.', how: 'yours', tone: 'bad' })),
  ];
  const held = (id: CompanyId) => signed.some((c) => c.company === id);
  const trade: Tie[] = RIVALRIES.map(([x, y]): Tie => {
    const mine = held(x) ? x : held(y) ? y : null;
    return { a: name(x), b: name(y), word: 'Rivals', note: mine ? `You carry ${name(mine)}, so ${name(mine === x ? y : x)} will not sign with you.` : 'Neither will share a car with the other.', how: 'public', tone: 'bad' };
  });
  return [
    { id: 'team', title: 'Your team', empty: '', ties: ours },
    { id: 'paddock', title: 'In the paddock', empty: 'Nothing you have heard yet.', ties: save.world ? paddock(save.world, save.career.driver.id) : [] },
    { id: 'sponsors', title: 'Your sponsors', empty: 'No sponsors signed.', ties: deals },
    { id: 'companies', title: 'Between companies', empty: '', ties: trade },
  ];
}
