import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, parseSave } from '../src/core/build.ts';
import { ensureWorld } from '../src/world/save.ts';
import { fieldFromWorld } from '../src/world/field.ts';
import { attitude, bondOf, moodOf, newBond, remember, standing } from '../src/world/people.ts';
import * as C from '../src/world/calls.ts';
import { BEATS, reaction, theirCall, yourCall } from '../src/world/talk.ts';
import { judge, incidents } from '../src/race/judge.ts';
import { rivalPage } from '../src/world/notebook.ts';
import { createRace, step } from '../src/race/sim.ts';
import { createTrack } from '../src/race/track.ts';
import { KESTREL } from '../src/race/kestrel.ts';
import type { ContactSnap, RaceEvent } from '../src/core/types.ts';

const hit = (snap: Partial<ContactSnap>, power = 8, time = 20): RaceEvent => ({ time, kind: 'contact', cars: ['a', 'b'], detail: String(power), snap: { gap: 0, side: 1.8, v: [40, 40], toward: [0, 0], loose: [false, false], ...snap } });

test('the judge blames whoever moved in, and says unsure when it cannot tell', () => {
  assert.equal(judge(hit({ toward: [3, 0] })).fault, 'a', 'a swerved into b');
  assert.equal(judge(hit({ toward: [0, 3] })).fault, 'b');
  assert.equal(judge(hit({ toward: [1, 0.6] })).fault, null, 'both drifted');
  assert.equal(judge(hit({ gap: 4, side: 0.3, v: [30, 40] })).fault, 'b', 'b ran into the back of a');
  assert.equal(judge(hit({ gap: -4, side: 0.3, v: [42, 33] })).fault, 'a');
  assert.equal(judge(hit({ gap: 4, side: 0.3, v: [30, 40], toward: [3, 0] })).fault, 'a', 'a moved across in front of b');
  assert.equal(judge(hit({ toward: [5, 0], loose: [true, false] })).fault, null, 'a car already out of control');
  assert.equal(judge(hit({ toward: [5, 0] }, 2)).fault, null, 'a rub');
  const dive: RaceEvent = { time: 19, kind: 'dive', cars: ['b', 'a'] };
  assert.equal(judge(hit({ gap: 1.5 }), [dive]).fault, 'b', 'a lunge from behind');
});

test('several touches close together are one incident, with what came of it', () => {
  const list = incidents([hit({ toward: [3, 0] }, 6, 20), hit({ toward: [0, 4] }, 12, 21), { time: 22, kind: 'spin', cars: ['b'] }, hit({ toward: [0, 3] }, 5, 60)], 'a', 'b');
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].fault, list[0].heavy, list[0].spun], ['you', true, true], 'the first hit decides blame');
  assert.equal(list[1].fault, 'them');
});

test('memories move feelings, and feelings change how the rival races, not how fast', () => {
  const b = newBond(), start = attitude(b, 0.7);
  for (let i = 0; i < 3; i++) remember(b, { kind: 'contact', fault: 'you', heavy: true, season: 1, round: 'R', circuit: 'K' });
  const angry = attitude(b, 0.7);
  assert.equal(moodOf(b), 'bitter');
  assert.ok(angry.fight > start.fight && angry.room < start.room && angry.regard < start.regard);
  const calm = attitude(b, 0.3); assert.ok(calm.room > 1 && calm.fight === 0, 'a calm driver who distrusts you gives a wide berth instead');
  Object.assign(b.feel, { resentment: 5, trust: 75, friendship: 70, respect: 70 });
  const friend = attitude(b, 0.7); assert.ok(friend.room > 1 && friend.fight === 0); assert.equal(moodOf(b), 'warm');
  assert.ok(standing(b).some((s) => s.includes('friend')));
});

const news = (fault: 'you' | 'them' | 'unsure' | null) => ({ circuit: 'Kestrel Ridge', round: 'Round 1', together: { watched: 0, place: 3, theirPlace: 12, incident: fault ? { time: 30, power: 12, heavy: true, fault, spun: true, wall: false } : null } });
const world = () => ensureWorld(newSave(), 5).world!;

test('a heavy hit that was your fault brings an angry call, and each reply lands differently', () => {
  const ways = [0, 1, 2, -1].map((n) => {
    const w = world(); assert.equal(C.afterRace(w, news('you')), 'blame');
    const call = C.incoming(w)!; assert.equal(call.replies.length, 3); assert.ok(call.replies.every((r) => r.tone));
    C.answer(w, n); assert.equal(C.incoming(w), null); assert.ok(C.talkedThisGap(w));
    return { tone: call.replies[n]?.tone ?? 'Silent', feel: bondOf(w, w.rivalId!).feel };
  });
  assert.equal(new Set(ways.map((r) => JSON.stringify(r.feel))).size, 4);
  // every written apology for a hit of yours soothes, and hanging up stings
  for (const e of C.EXCHANGES.filter((e) => e.topic === 'blame')) assert.equal(e.replies.length, 3);
  assert.ok(C.effect('Sorry', 'you', 'sharp').resentment! < 0 && C.effect('Cocky', 'you', 'sharp', true).trust! < 0);
  assert.ok(ways[3].feel.resentment > 63);
});

test('no exchange is ever heard twice, and silence follows when there is nothing new', () => {
  const w = world(), heard: string[] = [];
  for (let i = 0; i < 12; i++) {
    w.seasons[0].next = i; C.afterRace(w, news('you'));
    const call = C.incoming(w); if (call) { heard.push(call.open); C.answer(w, 2); }
  }
  assert.ok(heard.length >= 3); assert.equal(new Set(heard).size, heard.length);
  assert.equal(new Set(C.EXCHANGES.map((e) => e.id)).size, C.EXCHANGES.length);
  assert.equal(new Set(C.EXCHANGES.map((e) => e.open)).size, C.EXCHANGES.length);
});

test('you can ring them once a gap, and an unanswered call is remembered', () => {
  const w = world();
  assert.ok(C.ask(w, 'amends')); assert.equal(C.ask(w, 'needle'), '', 'one conversation a gap');
  w.seasons[0].next = 1; assert.ok(C.ask(w, 'needle'));
  C.afterRace(w, news('you')); assert.ok(C.incoming(w));
  w.seasons[0].next = 2; C.afterRace(w, news(null));
  assert.ok(bondOf(w, w.rivalId!).memories.some((m) => m.kind === 'ignored'));
});

test('the rival’s feelings are saved, shown in words, and reach the race', () => {
  const save = ensureWorld(newSave(), 5), w = save.world!;
  C.afterRace(w, news('them'));
  const page = rivalPage(save)!; assert.ok(page.memories[0].includes('spun you')); assert.ok(page.standing.length >= 3); assert.ok(!/\d/.test(page.standing.join('')), 'no numbers shown');
  assert.deepEqual(parseSave(JSON.stringify(save))!.world!.bonds, w.bonds);
  const { entry } = fieldFromWorld(w, 'feeder', 9, save.career.team.entries[0].build);
  assert.deepEqual(entry.watch, [save.career.driver.id, w.rivalId]);
  assert.ok(typeof entry.relations!.find((r) => r.from === w.rivalId)!.fight === 'number');
});

test('a real collision in the race carries what the judge needs', () => {
  const save = ensureWorld(newSave(), 5), { entry } = fieldFromWorld(save.world!, 'feeder', 9, save.career.team.entries[0].build), track = createTrack(KESTREL);
  const r = createRace({ format: { kind: 'sprint', laps: 1, trackId: track.id }, cars: entry.cars.slice(0, 2), drivers: entry.drivers.slice(0, 2), seed: 3 }, track);
  r.countdown = 0; const [a, b] = r.cars, tx = Math.sin(a.heading), tz = Math.cos(a.heading);
  Object.assign(b, { x: a.x + tx * 4.4, z: a.z + tz * 4.4, s: a.s + 4.4, lat: a.lat, heading: a.heading, y: a.y });
  Object.assign(a, { vx: tx * 40, vz: tz * 40 }); Object.assign(b, { vx: tx * 28, vz: tz * 28 });
  for (let i = 0; i < 30 && !r.events.some((e) => e.kind === 'contact'); i++) step(r, r.cars.map(() => ({ steer: 0, throttle: 0, ride: 'medium' })));
  const e = r.events.find((x) => x.kind === 'contact')!;
  assert.equal(judge(e, r.events).fault, a.id, 'the car behind ran into the one in front');
});

test('a call runs to a few turns, the preview is the face you get, and no turn is heard twice', () => {
  const heard: string[] = [];
  for (let i = 0; i < 9; i++) {
    const w = world(); w.seed += i; const b = bondOf(w, w.rivalId!); b.said = [...heard];
    C.afterRace(w, news('you')); const talk = theirCall(w, 'Them'); if (!talk) continue;
    let turn = talk.first, turns = 0;
    for (;;) {
      const n = i % (turn.choices.length - 1), r = talk.pick(n);
      assert.equal(r.emotion, turn.choices[n].preview); assert.equal(turn.choices.at(-1)!.tone, 'Silent');
      if (turns++) { const beat = BEATS.find((x) => x.line === turn.line)!; assert.ok(!heard.includes(beat.id)); heard.push(beat.id); }
      if (!r.next) { assert.ok(r.end); break; }
      turn = r.next;
    }
    assert.ok(turns <= 3);
  }
  assert.ok(heard.length >= 3, 'follow-up turns happen');
  assert.equal(new Set(BEATS.map((x) => x.id)).size, BEATS.length);
});

test('you can ring and keep talking, and hanging up part way ends it', () => {
  const w = world(), talk = yourCall(w, 'Them')!;
  const r = talk.pick(0); assert.ok(r.back); assert.equal(yourCall(w, 'Them'), null, 'one conversation a gap');
  if (r.next) { const silent = talk.pick(r.next.choices.length - 1); assert.equal(silent.next, null); assert.equal(silent.end!.status, 'You hung up.'); }
});

test('the faces differ with what was said', () => {
  assert.equal(reaction('Sorry', C.effect('Sorry', 'you', 'bitter'), -2, true), 'surprised');
  assert.equal(reaction('Cocky', C.effect('Cocky', 'you', 'bitter', true), -2), 'furious');
  assert.equal(reaction('Warm', C.effect('Warm', 'none', 'warm'), 1.5), 'warm');
});
