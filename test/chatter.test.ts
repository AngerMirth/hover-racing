import test from 'node:test';
import assert from 'node:assert/strict';
import { POOLS, createChatter } from '../src/app/chatter.ts';
import { CHASSIS, ENGINES, LIVERIES, MOUNTS, CONTROLS, PRESETS } from '../src/core/build.ts';
import type { ChangeKind } from '../src/app/garage.ts';

const seeded = (n: number) => () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
const OPTIONS: [ChangeKind, string, string][] = [
  ...Object.entries(CHASSIS).map(([k, v]) => ['chassis', v, k] as [ChangeKind, string, string]), ...Object.entries(MOUNTS).map(([k, v]) => ['mount', v, k] as [ChangeKind, string, string]),
  ...Object.entries(ENGINES).map(([k, v]) => ['engine', v.name, k] as [ChangeKind, string, string]), ...[4, 5, 6, 7, 8].map((n) => ['emitters', `${n} emitters`, String(n)] as [ChangeKind, string, string]),
  ...Object.entries(CONTROLS).map(([k, v]) => ['control', v, k] as [ChangeKind, string, string]), ...Object.entries(LIVERIES).map(([k, v]) => ['livery', v.name, k] as [ChangeKind, string, string]),
  ...PRESETS.map((p) => ['preset', p.name, p.id] as [ChangeKind, string, string]), ['finish', 'League One', 'league1'], ['finish', 'Feeder league', 'feeder'],
  ...['frontWing', 'canards', 'fenders', 'rearWing', 'winglets', 'diffuser'].flatMap((k) => [['aero', `${k} fitted`, `${k}:on`], ['aero', `${k} removed`, `${k}:off`]] as [ChangeKind, string, string][]),
];

test('the mechanic has plenty to say: every option is covered, templates resolve, and lines vary', () => {
  let clock = 0; const c = createChatter(seeded(7), () => (clock += 60)); // a slow clock so the "changing your mind" lines stay out of this test
  const seen = new Set<string>(); let last = '';
  for (let i = 0; i < 600; i++) {
    const [kind, label, value] = OPTIONS[Math.floor(seeded(i + 1)() * OPTIONS.length)], l = c.react(kind, label, value);
    assert.ok(l.text.length > 6 && !/[{}]/.test(l.text) && !/\s{2}/.test(l.text), `bad line: ${l.text}`);
    assert.ok(['focused', 'pleased', 'unimpressed'].includes(l.mood) && l.gesture);
    assert.notEqual(l.text, last, 'never the same line twice in a row'); last = l.text; seen.add(l.text);
  }
  assert.ok(seen.size > 120, `plenty of different lines (${seen.size})`);
  for (const [k, pool] of Object.entries(POOLS.GENERIC)) assert.ok(pool.length >= 5, `${k} pool is big enough`);
  for (const [kind, , value] of OPTIONS) if (['chassis', 'mount', 'engine', 'livery'].includes(kind)) assert.ok(POOLS.SPECIFIC[`${kind}:${value}`], `specific lines for ${kind}:${value}`);
});

test('repeating the same choice does not repeat the same words soon', () => {
  const c = createChatter(seeded(3), () => 0 + Math.random() * 0 + 1e6); // clock never close together
  const texts: string[] = []; for (let i = 0; i < 40; i++) texts.push(c.react('livery', 'Marigold', 'marigold').text.slice(0, 22));
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < Math.min(texts.length, i + 5); j++) assert.notEqual(texts[i], texts[j], 'no repeat within five lines');
});

test('scene chatter pools do not repeat back to back and notice quick changes and reversals', () => {
  const c = createChatter(seeded(11), () => 1e6);
  for (const f of [c.greet, c.poke, () => c.mutter(false), () => c.mutter(true), () => c.repaired({ emitters: 1, lost: [], hurt: [], control: false }), () => c.repaired({ emitters: 2, lost: ['front wing'], hurt: [], control: true })]) { let prev = ''; for (let i = 0; i < 150; i++) { const l = f(); assert.notEqual(l.text, prev); prev = l.text; assert.ok(!/[{}]/.test(l.text)); } }
  let now = 0; const d = createChatter(() => 0.1, () => now), out: string[] = [];
  for (const v of ['needle', 'maul', 'warden', 'needle']) { now += 3; out.push(d.react('chassis', v, v).text); }
  assert.ok(out.some((t) => POOLS.RAPID.concat(POOLS.REVERT).some((r) => t.includes(r.replace(/^[+-]/, '').replace('{n}', '').trim().slice(0, 14)))), `quick changes are noticed: ${out.join(' | ')}`);
});

test('the mechanic names what was repaired after a session, with no blanks left in the line', () => {
  const c = createChatter(seeded(3), () => 1e6);
  const cases = [{ emitters: 1, lost: [], hurt: [], control: false }, { emitters: 3, lost: [], hurt: [], control: false }, { emitters: 0, lost: ['front wing'], hurt: [], control: false }, { emitters: 0, lost: ['front wing', 'diffuser'], hurt: [], control: false }, { emitters: 0, lost: [], hurt: ['fenders'], control: false }, { emitters: 0, lost: [], hurt: [], control: true }, { emitters: 2, lost: ['rear wing'], hurt: ['canards'], control: true }];
  for (const b of cases) for (let i = 0; i < 6; i++) { const l = c.repaired(b); assert.ok(l.text.length > 10 && !/[{}]|undefined|  /.test(l.text), l.text); }
});
