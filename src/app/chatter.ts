import { LIVERIES } from '../core/build.ts';
import type { Mood } from '../art/mechanic.ts';
import type { Gesture } from '../art/life.ts';
import type { ChangeKind } from './garage.ts';
import type { Broken } from '../race/damage.ts';

/**
 * What the head mechanic says. PLACEHOLDER FLAVOUR written by the implementer, not authored character writing: the point of this module is variety.
 * Lines come from pools (generic per kind, plus specific to the part chosen), never repeat within a window, sometimes gain a short aside,
 * and notice patterns (changing your mind a lot, going back to a previous choice). A leading '+' marks a pleased line, '-' an unimpressed one.
 */
export interface Line { text: string; mood: Mood; gesture: Gesture }

const GENERIC: Record<string, string[]> = {
  preset: [
    '{n}. Right, I know this one. Hold still while I swap the bits.', '{n} it is. Give me a minute, there is a lot of unbolting.', '+Ah, {n}. That one has history, and not all of it good.',
    'Swapping everything over to {n}. Mind your toes.', '{n}... all right. Spanners out, everybody.', '+Good, I was getting bored of the old setup anyway.',
    '-Whole car again? Fine. I will put the kettle on after.', 'Strip it back, build it up. {n}. Standard Tuesday.', 'That is {n} on the stands. Looks right from here.',
    '+{n}! Now we are talking. Hand me the torque wrench.', 'Starting from {n}, are we? Sensible. Nobody builds from nothing.', 'Parts everywhere, but it is coming together as {n}.',
  ],
  chassis: [
    '{n}? Fine. I will have to re-hang the whole car.', 'New {n} chassis on the stands. Every bracket is in a different place.', '-{n} again? Make up your mind, my back is in this.',
    '+{n}. Right. I can work with that.', 'That changes where everything bolts. Give me a minute with the {n}.', 'Swapping to the {n}. Do not touch anything warm.',
    '{n}. Bare frame first, the rest follows.', 'I would measure twice with the {n}, but you are not paying me for twice.',
  ],
  mount: [
    '{n} engines. That moves the weight, so mind the handling.', 'Re-plumbing for {n}. Every hose changes length.', '{n}: fine. The ducting is a puzzle, but I like puzzles.',
    '-Moving the engines again? They are not furniture.', '+{n}. Neat. Everything is in the right place for it.', 'Right, {n}. Mounts out, mounts in.',
  ],
  engine: [
    '{n} it is. Check the cooling units are all still seated.', 'Swapping in the {n}. Careful, it is hot work even when it is cold.', '{n}. Let me bleed the lines before you ask me anything.',
    '+{n}! Good choice. Lovely noise on that one.', 'New {n} in. Cooling units next.', 'Engine out, {n} in. Do not breathe on the intake.',
  ],
  emitters: [
    '{num} emitters, matched left to right. Lift has to be even or she will tilt.', '-Pulling an emitter? They are not cheap, you know.', '{num}. Fitting the set evenly so she sits level.',
    '+{num} emitters: that is a proper cushion.', 'Count is {num} now. I will recheck the spacing.', 'Right, {num} emitters. Each one is hand-seated, so go easy on me.',
  ],
  control: [
    '{n}. Make sure they swing clean before you trust them.', 'Fitting the {n}. Little things, big consequences.', '+{n}: neat. Nice and crisp, those.',
    '{n}, then. I will grease the pivots.', '-Swapping control surfaces again? Every pivot is a new thing to squeak.', '{n}. Steering authority changes with these. Test before you commit.',
  ],
  finish: [
    '{n} finish. Same car underneath, different promise on the door.', 'Fresh bodywork: {n}. Smooths over a lot of sins.', '+{n} finish looks the part, I will give it that.',
    '{n}... I will re-tape the panels.', 'Bodywork is different, mechanics are not. Remember that.',
  ],
  livery: [
    '{n}? Suits her. Do not let anyone scrape it.', '+{n}! That will turn heads in the pit lane.', '{n}. I will wipe her down so it shows properly.',
    'Painting her {n}. Do not stand on the wet bit.', '-{n}. Bold. I would have said something else, but it is your car.', '+Now that is a livery. {n} wears well.',
    '{n} it is. Cameras will love it. So will the bugs.', 'Spray gun out. {n}, going on in a nice even coat.',
  ],
  'aero:on': [
    '{n} on. Everything on a wing costs you somewhere else.', 'Bolting on the {n}. More grip, more drag, same old trade.', '+{n}: that gives her some bite.',
    '{n} fitted. Check it is square before the first run.', 'Fitted the {n}. Mind it near the wall, they snap.',
  ],
  'aero:off': [
    '{n} off. Lighter and cleaner, if a bit nervous.', '-Taking the {n} off? You will feel the difference, one way or another.', 'No {n} now. Less drag, less downforce, simple as that.',
    '{n} removed. I will pile it with the others.', '+Less is more. {n} gone and she looks tidier.',
  ],
};
const SPECIFIC: Record<string, string[]> = {
  'chassis:needle': ['Needle: long and low. Lovely line, nowhere to hide a spanner.', '+The Needle. Looks like it is doing two hundred standing still.', 'Needle is a thin one. Light, quick, and you will feel every bump through it.'],
  'chassis:maul': ['Maul. Blunt and heavy. It will shove back when it gets shoved.', '+A Maul! Solid. Like parking a skip on a cushion of air.', 'Maul is a lump, but a friendly lump. Mind the weight on the stands.'],
  'chassis:warden': ['Warden: high cockpit. You will see over everything, and everything will see you.', 'Warden. Tall in the seat. Good view, bit of a sway in the corners, I would bet.', '+The Warden has a proper perch. Driver sits up like a lifeguard.'],
  'mount:stacked': ['Stacked up the middle. Slim from the front, full panels down the sides. Tidy.', 'Stacked central keeps the flanks covered. I like a covered flank.', '+Stacked? Best protected layout we have. Sensible.'],
  'mount:central': ['Side by side, centre-mounted. Slim panels, so keep contact short.', 'Central pair. Balanced, but the side panels are on the thin side.', 'Two across the middle. Fair compromise, if you ask me.'],
  'mount:spaced': ['Spaced right out. Hood panels only, flanks wide open.', '-Spaced engines? Every shove is going straight into the hardware.', 'Wide engines. Plenty of room to work, nothing to hide behind.'],
  'chassis:kite': ['A Kite. It is more holes than car, but it was cheap.', '-Kite. I have seen sturdier garden furniture. We will make it work.', '+The Kite! Everyone starts somewhere, and this is somewhere.'],
  'chassis:mako': ['Mako. Short and twitchy. It will turn before you have finished asking.', '+A Mako. Feisty little thing. Mind the back end.'],
  'chassis:ampere': ['Ampere: open spine, forked nose. Do not let anyone lean on it.', '+The Ampere. Looks like it is already switched on.'],
  'chassis:anvil': ['Anvil. You could drive through a wall. Please do not.', '+An Anvil! I will need a bigger jack, and I am not sorry.'],
  'chassis:manta': ['Manta: wide and flat. It will stick in the corners.', '+The Manta. All floor. Lovely thing to work under, if there were room.'],
  'chassis:lancet': ['Lancet. All nose. Glorious in a straight line.', '-A Lancet. Beautiful, and it hates corners. Just so you know.'],
  'chassis:wisp': ['Wisp. I am afraid to touch it, and I am the mechanic.', '+The Wisp. There is almost nothing there. Exquisite.'],
  'chassis:sovereign': ['+A Sovereign. They do not hand these to just anyone.', 'Sovereign tub. I will be washing my hands before I touch it.'],
  'engine:mule': ['A Mule. Heavy, slow, cheap. It does turn up, mostly.', '-Mule engines. Well. They are engines.'],
  'engine:salvage': ['Scrapper: quick for the money. Keep it serviced or it will bite.', '-That Scrapper came out of a wreck. I recognise the dent.'],
  'engine:bulldog': ['+Bulldog. Shoves like a freight lift and never complains.', 'Bulldog. Plenty of pull, not much top end.'],
  'engine:monsoon': ['Monsoon: thrifty and dependable. My kind of engine.', '+Monsoon. Two coolers and no drama.'],
  'engine:snap': ['Snap answers the moment you ask. Ask carefully.', '+A Snap engine. Jumpy, in the good way.'],
  'engine:gale': ['Gale: clean ducting, nice on the straights.', '+The Gale. Somebody at Strake actually sweated over that intake.'],
  'engine:arc': ['Arc. Six coolers a side and a temper. Watch the budget.', '-Arc engines. I will need more coolers, more seals, and a lie down.'],
  'engine:stiletto': ['Stiletto: fastest thing there is, eventually.', '+A Stiletto. Give it a long straight and stand back.'],
  'engine:seraph': ['+Seraph. Light as anything. Costs as much as a house.', 'Seraph. Look after it and it will look after you.'],
  'engine:zephyr': ['+A Zephyr. Vesper do not hand those to just anyone.', 'Zephyr. Quick as they come. Skimp on its servicing and you will regret it.'],
  'engine:tempest': ['+A Tempest! Works hardware. Do not tell the neighbours.', 'Tempest. Voltaic will want to hear it is being treated well.'],
  'engine:upkeep:none': ['-No servicing at all? Then do not look at me when an engine stops.', '-You want me to leave the engines alone? On your head.'],
  'engine:upkeep:minimum': ['-Bare minimum it is. I will do what I can, and no promises.', 'Skimping on seals. It will probably be fine. Probably.'],
  'engine:upkeep:full': ['+Full service. Thank you. I will sleep tonight.', '+Proper servicing. The engines appreciate it.'],
  'engine:cyclone': ['Cyclone is the thirsty one: wide intake, four cooling units each.', '+Cyclone. Big mouth, big appetite. I will stock the cooling units.', 'A Cyclone drinks air like it is free. Keep an eye on the heat.'],
  'engine:lance': ['Lance: long, slim, only two cooling units a side. Fine until it is not.', '+Lance. Sleek. Sounds like tearing silk.', 'Lance has fewer cooling units to lean on. Do not cook it.'],
  'emitters:4': ['Four. Bare minimum. She will lift, but do not ask for miracles.', '-Four emitters? Brave. Or broke.'],
  'emitters:6': ['Six: the sensible middle.', '+Six emitters. Balanced, like a well-made sandwich.'],
  'emitters:8': ['Eight! That is a lot of lift to keep happy.', '+Eight emitters. She will float like a duchess.'],
  'control:blade': ['Blade fins. Sharp little things, mind your knuckles.', '+Blades. They bite the air nicely.'],
  'control:delta': ['Delta vanes. Wide, flat, forgiving.', '+Deltas. Calm and steady, like a good dog.'],
  'control:plank': ['Plank and strut. Old school. Honest, if not pretty.', 'A plank on a strut. Grandad would approve. Simple and it works.'],
  'livery:ember': ['Ember: red and a bit of gold. Looks fast even in the garage.'], 'livery:glacier': ['Glacier. Cool as you like. Shows every oil drip, mind.'],
  'livery:nightjar': ['Nightjar: dark, with a bit of electric. Looks like it is sneaking up on someone.'], 'livery:marigold': ['Marigold. Cheerful. Reminds me of a taxi, in a good way.'],
  'livery:verdant': ['Verdant. Green. The garden is finally going to match.'], 'livery:cobalt': ['Cobalt. Deep blue, clean white. Very respectable.'],
  'livery:orchid': ['Orchid. Purple and cyan. Not subtle, and that is the point.'], 'livery:slate': ['Slate: grey with a yellow flash. Quiet, but not shy.'],
  'livery:saffron': ['Saffron. Warm orange, navy trim. Sunset on a chassis.'], 'livery:crimson': ['Crimson. Dark red, gold trim. Proper old-money racing colours.'],
  'aero:rearWing:on': ['Rear wing is up. She will sit down at the back now.'], 'aero:canards:on': ['Canards: the little wings at the nose. Fiddly, but they work.'],
  'aero:diffuser:on': ['Diffuser is in. Air goes out the back the way it should.'], 'aero:winglets:on': ['Winglets. Tiny, but I have seen them save a race.'],
  'aero:fenders:on': ['Fenders: keeps the rubbish off the engines. Mostly.'], 'aero:frontWing:on': ['Front wing. First thing to hit anything, so do not be precious.'],
};
// a sponsor's colours, only ever worn by its Partner
for (const [id, L] of Object.entries(LIVERIES)) if (L.company) SPECIFIC[`livery:${id}`] = [`${L.name}. You do not get to wear those by asking nicely.`];
const ASIDES = ['Kettle is on, by the way.', 'Do not lean on that.', 'Mind the cable.', 'Tea has gone cold again.', 'Pass me the small spanner.', 'Quiet in here today.', 'I have seen worse.', 'I have seen better, too.',
  'Nobody tell the boss.', 'That is a job for the afternoon.', 'Remind me to oil that later.', 'Third time I have said that this week.', 'Hope you have got insurance.', 'Never mind me, just muttering.',
  'Now, where did I put that rag?', 'Back in a tick.', 'Bit draughty in here today.', 'Could do with a coat of paint in here.', 'Careful, it is sharper than it looks.', 'It never gets easier. It does get faster.'];
const RAPID = ['That is a lot of changes in a short time. I am keeping up, but I am not happy.', '-Bolts in, bolts out. I am getting dizzy.', 'Are we deciding, or just fiddling?', '-Every change is another half hour, you know.',
  'Plenty of chopping and changing today.', '-I will leave the spanner out. Clearly we are not done.'];
const REVERT = ['Back to {n}? Good, I had not put the tools away.', '-And we are back to {n}. Cheers for the exercise.', '+{n} again. Honestly, I liked it better too.', 'That is {n} again. I did say.'];
const GREET = ['Back already?', 'Ah, there you are. The car has been asking after you.', 'Workshop is open. Mind the oil.', '+Good timing. I have just finished tidying.', 'Welcome back. I moved a few things, do not ask where.', 'Ready when you are.',
  'Kettle is on, if anyone is asking.', 'Mind the floor, it has just been cleaned. Well, the bot did it.', '+There she is. Missed the noise.', 'Oh good, someone to hold things.', 'Everything is where I left it. Mostly.',
  'Quiet day. I will take it.', 'Car is on the stands. What are we doing to it?', 'Door is a bit draughty, ignore that.'];
const POKE = ['Yes? I am busy. Well, I look busy.', 'Hm? Oh, it is you. Pass me that rag.', 'If you are after a lift, the door is right there.', 'Did you want something, or just keeping me company?', 'Careful, I am holding a spanner.',
  'I could talk about hover tech all day. Do not test me.', 'That tickles. Do not.', 'Right. I am here. What is wrong now?', 'Nothing is on fire. Yet.', 'Stop that. Go and look at the car.', '+Good to see you. Really. Kettle is on.',
  'Poke me again and I am putting you on the stands.', '-I am in the middle of something delicate here.', 'You are doing it again. The poking.', 'Fancy a brew? No? Me neither. Back to work.', 'Do not mind me. I am part of the furniture.',
  'Everything is bolted down. Except me.', 'I was just about to ask you something. Forgot what.', 'Nice day for it. Whatever it is.', 'Have you seen my small spanner? Never mind, it is in my belt.', 'Any news from the track? No? Right.',
  'Something wrong with the car, or are you just procrastinating?', '+You are all right, you know that?', '-If I look unimpressed, it is my resting face.'];
const MUTTER = ['...where did I put that torque wrench?', 'Hm. That is not right. Oh, it is.', 'Should have been a baker.', 'If it is loose, tighten it. If it is tight, leave it.', 'Mind the hoses.', 'Lovely light today.',
  'Another tin of grease gone. Where do they go?', 'Whistling does not help the work, but it does not hurt.', 'I could fix that in my sleep. And I have.', 'Tea. I need tea.', 'She will run clean if I have anything to do with it.',
  'Rain tomorrow, I reckon. Knees never lie.', 'Somebody is using my good spanner again.', 'Tiny fix, big headache. Standard.', 'Hold on... no. False alarm.', 'That bot is cleaner than I am.', 'Never trust a bolt that has been painted over.',
  'Hmm. Smells like hot metal. Good sign.', 'One day I will finish this list.', 'Quiet enough to hear the lamps hum.'];
const MUTTER_CAT = ['Cat has been on that box since breakfast. Do not wake her.', 'Do not mind the cat, she is the foreman.'];
/** What she says when the garage has just put race damage right. {part}: one aero piece; {num}: how many emitters; {what}: a list, when several kinds of thing were fixed. */
const REPAIR = {
  emitter: ['We have changed that emitter, you are good to go.', 'New emitter is in. Try to keep this one.', '+Swapped the tired emitter. She sits level again.'],
  emitters: ['We have changed those {num} emitters. She is level again.', '{Num} new emitters, all matched. You are good to go.', '-{Num} emitters. They do not grow on trees, you know.'],
  lost: ['You left your {part} out on the track, so we found you a new one.', 'New {part} is on. The old one belongs to the circuit now.', '-One {part}, gone. I have bolted another one on. You are welcome.'],
  losts: ['Well, you left some aero pieces on the track, but we got you some new ones.', '-Half your aero is still out there. Fresh pieces are bolted on.', 'New aero all round. Somebody at the circuit has a nice set of souvenirs.'],
  hurt: ['That {part} was looking sorry for itself. All sorted now.', '{Part} was bent. It is not any more.', '+Patched up the {part}. Looks like it never happened.'],
  engine: ['Your engine is sorted. It would not have gone wrong if it had been looked after.', '-Engine trouble. That is what a thin service budget buys you.', '-I have put the engine right. Let me do the servicing properly and I will not have to.'],
  control: ['Control surfaces were bent. I have straightened you out.', 'Sorted that bent control surface. She will turn properly again.'],
  mixed: ['Rough one out there. We have put {what} right, and you are good to go.', 'We have sorted {what}. Try to bring it all home next time.', '-{What}, all needing work. It is done. Go easier, would you?'],
};
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

export const POOLS = { GENERIC, SPECIFIC, ASIDES, RAPID, REVERT, GREET, POKE, MUTTER, MUTTER_CAT, REPAIR };
const short = (s: string) => s.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+(fitted|removed)$/, '').trim();
const parse = (raw: string): { text: string; mood: Mood } => (raw[0] === '+' ? { text: raw.slice(1), mood: 'pleased' } : raw[0] === '-' ? { text: raw.slice(1), mood: 'unimpressed' } : { text: raw, mood: 'focused' });
const GESTURE_FOR: Record<Mood, Gesture[]> = { pleased: ['nod', 'nod', 'tilt'], unimpressed: ['shrug', 'shake', 'sigh'], focused: ['lean', 'tilt', 'nod', 'lookUp'] };

export function createChatter(rand: () => number = Math.random, now: () => number = () => performance.now() / 1000) {
  const recent = new Map<string, number[]>(), history: { kind: string; value: string; at: number }[] = [];
  let lastRapid = -99, count = 0; const usedAt = new Map<string, number>();
  const pick = (key: string, pool: string[]) => {
    const r = recent.get(key) ?? [], free = pool.map((_, i) => i).filter((i) => !r.includes(i)), i = free[Math.floor(rand() * free.length)] ?? Math.floor(rand() * pool.length);
    r.push(i); while (r.length > Math.min(pool.length - 1, 9)) r.shift(); recent.set(key, r);
    return pool[i];
  };
  const finish = (raw: string, vars: Record<string, string> = {}, aside = 0): Line => {
    const p = parse(raw.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''));
    let text = p.text; if (aside && rand() < aside && text.length < 72) text += ' ' + pick('aside', ASIDES);
    const g = GESTURE_FOR[p.mood]; return { text, mood: p.mood, gesture: g[Math.floor(rand() * g.length)] };
  };
  return {
    /** A reaction to a change in the garage. `value` is the option id (or "key:on" / "key:off" for aero). */
    react(kind: ChangeKind, label: string, value = ''): Line {
      const n = short(label), vars = { n, num: NUM[Number(value)] ?? '' }, h = history;
      h.push({ kind, value, at: now() });
      const prev = h[h.length - 2], prev2 = h[h.length - 3];
      const revert = prev && prev2 && prev.kind === kind && prev2.kind === kind && prev2.value === value && prev.value !== value;
      const recent4 = h.length >= 4 && now() - h[h.length - 4].at < 25;
      if (revert && rand() < 0.6) return finish(pick('revert', REVERT), vars);
      if (recent4 && now() - lastRapid > 20 && rand() < 0.5) { lastRapid = now(); return finish(pick('rapid', RAPID), vars); }
      const gkey = kind === 'aero' ? `aero:${value.endsWith(':on') ? 'on' : 'off'}` : kind, spec = SPECIFIC[`${kind}:${value}`];
      const skey = `${kind}:${value}`; count++;
      const useSpec = spec && rand() < 0.5 && count - (usedAt.get(skey) ?? -99) > 2 * spec.length + 2; if (useSpec) usedAt.set(skey, count);
      const raw = useSpec ? pick(skey, spec) : pick(gkey, GENERIC[gkey]);
      return finish(raw, vars, 0.28);
    },
    greet: () => finish(pick('greet', GREET)),
    poke: () => finish(pick('poke', POKE)),
    mutter: (cat = false) => finish(pick('mutter', cat && rand() < 0.3 ? MUTTER_CAT : MUTTER)),
    /** After a session: what the garage has just repaired. */
    repaired(b: Broken): Line {
      const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
      const things = [b.emitters ? (b.emitters === 1 ? 'the emitter' : 'the emitters') : '', ...[...b.lost, ...b.hurt].map((x) => `the ${x}`), b.control ? 'the control surfaces' : '', b.engines ? (b.engines === 1 ? 'the engine' : 'the engines') : ''].filter(Boolean);
      const kind: keyof typeof REPAIR = things.length === 1 ? (b.engines ? 'engine' : b.emitters ? (b.emitters === 1 ? 'emitter' : 'emitters') : b.control ? 'control' : b.lost.length ? 'lost' : 'hurt') : b.lost.length > 1 && !b.emitters && !b.control && !b.hurt.length ? 'losts' : 'mixed';
      const vars: Record<string, string> = { part: b.lost[0] ?? b.hurt[0] ?? '', num: NUM[b.emitters] ?? String(b.emitters), what: things.length > 3 ? 'the whole lot' : list(things) };
      for (const k of Object.keys(vars)) vars[k[0].toUpperCase() + k.slice(1)] = vars[k].charAt(0).toUpperCase() + vars[k].slice(1);
      return finish(pick(`repair:${kind}`, REPAIR[kind]), vars);
    },
  };
}
