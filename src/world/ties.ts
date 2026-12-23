/**
 * The relationships the player knows about. Words, never meters (design handoff §15). `how` says where the knowledge comes from:
 * public record, the player's own dealings, or something heard. Nothing generates heard ties or personal feuds yet, so none are listed.
 */
import type { SaveGame } from '../core/types.ts';
import { BOND_NAMES, COMPANIES, RIVALRIES, bondLevel, type CompanyId } from './sponsors.ts';

export type How = 'public' | 'yours' | 'rumour';
export type Tone = 'good' | 'bad' | 'plain';
export interface Tie { a: string; b: string; word: string; note: string; how: How; tone: Tone }
export interface TieGroup { id: string; title: string; empty: string; ties: Tie[] }

export function knownTies(save: SaveGame): TieGroup[] {
  const team = save.career.team.name ?? 'Your team', e = save.econ, name = (id: CompanyId) => COMPANIES[id].name, signed = e?.contracts ?? [];
  const ours: Tie[] = [
    { a: 'The owner', b: 'The lead mechanic', word: 'Grandfather and granddaughter', note: 'The ride-height system is their family’s: he began it, she made it work. He was a famous race engineer in his day.', how: 'yours', tone: 'good' },
  ];
  const deals: Tie[] = [
    ...signed.map((c): Tie => {
      const lv = bondLevel(e?.bond[c.company] ?? 0);
      return { a: team, b: name(c.company), word: `${c.role === 'major' ? 'Major' : 'Minor'} sponsor · ${BOND_NAMES[lv - 1]}`, note: ['A new partnership. They are still making up their minds.', 'They trust the team now.', 'As close as a sponsor gets.'][lv - 1], how: 'yours', tone: lv > 1 ? 'good' : 'plain' };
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
    { id: 'sponsors', title: 'Your sponsors', empty: 'No sponsors signed.', ties: deals },
    { id: 'companies', title: 'Between companies', empty: '', ties: trade },
    { id: 'paddock', title: 'In the paddock', empty: 'Nothing you have heard yet.', ties: [] },
  ];
}
