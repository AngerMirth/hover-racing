import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, topics } from '../src/app/tutorials.ts';
import { existsSync } from 'node:fs';
import { knownTies } from '../src/world/ties.ts';
import { COMPANIES, RIVALRIES, newEcon } from '../src/world/sponsors.ts';
import type { SaveGame } from '../src/core/types.ts';

const save = (econ = newEcon()) => ({ career: { team: {} }, econ }) as unknown as SaveGame;
const group = (s: SaveGame, id: string) => knownTies(s).find((g) => g.id === id)!;

test('every tutorial has its own id and something to read', () => {
  const all = topics();
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  for (const t of all) assert.ok(t.title && t.text.length && t.text.every((p) => p && !/undefined|NaN/.test(p)), t.id);
});

test('each filmed lesson has its film and its picture', () => {
  assert.deepEqual(topics().flatMap((t) => (t.clip ? [t.clip] : [])).sort(), [...CLIPS].sort());
  for (const c of CLIPS) for (const ext of ['webm', 'jpg']) assert.ok(existsSync(new URL(`../assets/clips/${c}.${ext}`, import.meta.url)), `${c}.${ext}`);
});

test('company rivalries are public from the start, and nothing is invented about people', () => {
  const s = save();
  assert.equal(group(s, 'companies').ties.length, RIVALRIES.length);
  assert.ok(group(s, 'companies').ties.every((t) => t.how === 'public'));
  assert.equal(group(s, 'sponsors').ties.length, 0);
  assert.equal(group(s, 'paddock').ties.length, 0);
});

test('signed and abandoned sponsors show up, and a rival of a sponsor is flagged', () => {
  const e = newEcon(); e.contracts.push({ company: 'aurelle', role: 'major' } as never); e.bond.aurelle = 70; e.gone.push('riot');
  const s = save(e), deals = group(s, 'sponsors').ties;
  assert.deepEqual(deals.map((t) => [t.b, t.tone]), [[COMPANIES.aurelle.name, 'good'], [COMPANIES.riot.name, 'bad']]);
  assert.match(deals[0].word, /Major sponsor · Partner/);
  assert.match(group(s, 'companies').ties[0].note, new RegExp(COMPANIES.halberd.name));
});
