/**
 * Phone calls between the player and their childhood rival: what they ring about, what can be said back, and what it does.
 * All lines are written by hand and each exchange happens at most once in a career, so nothing is ever repeated; when there is nothing new to say, there is no call.
 * {round} and {circuit} are where it happened. The rival is proud, competitive and has known the player since they were children.
 */
import { type Blame, type Memory, type Mood, type Shift, bondOf, gapOf, moodOf, remember, shift } from './people.ts';
import { currentSeason } from './advance.ts';
import type { Incident } from '../race/judge.ts';
import { rng } from './rng.ts';
import type { World } from './types.ts';

export type Tone = 'Cocky' | 'Blunt' | 'Fair' | 'Sorry' | 'Warm' | 'Joking' | 'Cold';
export type Topic = 'blame' | 'unsure' | 'sorry' | 'shrug' | 'clean' | 'gloat' | 'sore' | 'hungUp' | 'quietBitter' | 'quietSharp' | 'quietWarm';
export interface Reply { tone: Tone; text: string; back: string; /** claims it was not their fault */ deny?: true }
export interface Exchange { id: string; topic: Topic; open: string; replies: Reply[] }
const x = (id: string, topic: Topic, open: string, replies: [Tone, string, string, true?][]): Exchange => ({ id, topic, open, replies: replies.map(([tone, text, back, deny]) => ({ tone, text, back, ...(deny ? { deny } : {}) })) });

export const EXCHANGES: Exchange[] = [
  // you ran into them
  x('blame1', 'blame', 'You cost me that race. {circuit}. You know exactly what you did.', [
    ['Cocky', 'You were never going to win it. You’re not quick enough.', 'Say that again when you’re beside me. I’d love to see it.', true],
    ['Fair', 'We were both fighting for the same piece of road. Let’s have a cleaner one next time.', 'Funny how “the same piece of road” was the piece I was already on.', true],
    ['Sorry', 'You’re right. That was my fault, and I’m sorry.', '…Huh. I had a whole speech ready. Don’t do it again.'],
  ]),
  x('blame2', 'blame', 'Did you even see me? Or do you just shut your eyes and hope?', [
    ['Blunt', 'I saw you. I braked too late. That’s it.', 'At least you’ll say it. Brake earlier or stay behind me.'],
    ['Joking', 'Eyes open the whole time. That’s the worrying part.', 'It’s not funny. My crew are still picking bits of your car out of mine.'],
    ['Cocky', 'If you’d given me room like a grown-up, nothing would’ve happened.', 'There it is. It’s always someone else with you, isn’t it? Always has been.', true],
  ]),
  x('blame3', 'blame', 'That’s twice now I’ve sat there looking at a damage sheet with your name all over it. What is your problem?', [
    ['Sorry', 'No excuses. I’m driving like an idiot around you and I’ll fix it.', 'You’d better. I want to beat you, not bury you.'],
    ['Cold', 'Stay out of my way and your sheet stays clean.', 'Right. So that’s how it is now. Fine by me.'],
    ['Fair', 'I’m not aiming at you. Sit down with the footage and I’ll show you.', 'I’ve watched the footage. That’s why I’m ringing.', true],
  ]),
  // nobody could say whose fault it was: a proud person assumes it was yours
  x('unsure1', 'unsure', 'Nice move at {circuit}. Very subtle. Think nobody noticed?', [
    ['Fair', 'Honestly? From where I sat I couldn’t tell you who moved.', 'Hm. From where I sat neither could I. I’m still blaming you.'],
    ['Blunt', 'You turned in on me.', 'I took my line. You were just in it. Agree to disagree, I suppose.', true],
    ['Sorry', 'If that was me, I’m sorry. I didn’t mean it.', 'If. You always leave yourself a back door.'],
  ]),
  x('unsure2', 'unsure', 'We need to talk about whose corner that was.', [
    ['Joking', 'Yours. And mine. It was a very popular corner.', 'Ha. Shut up. Next time it’s mine.'],
    ['Cocky', 'The one in front owns the corner. Work out who that usually is.', 'Keep talking. I’m writing it all down for the day I lap you.'],
    ['Fair', 'Call it even, and we both leave a bit more next time.', '…Fine. A bit. Don’t make me regret it.'],
  ]),
  x('unsure3', 'unsure', 'My mechanic says it was your fault. I said she’s being generous to me. So which is it?', [
    ['Blunt', 'Fifty-fifty, and you know it.', 'Sixty-forty. You’re the sixty.'],
    ['Warm', 'Does it matter? I’m just glad you’re in one piece.', 'Don’t. Don’t go soft on me, it’s unsettling. …Yeah. You too.'],
    ['Cold', 'Ask someone who cares.', 'Wow. Alright. I’ll stop asking, then.'],
  ]),
  // they ran into you, and there is enough between you to admit it
  x('sorry1', 'sorry', 'Look. That one at {circuit} was on me. I’m only going to say it once.', [
    ['Warm', 'Thanks for saying it. That can’t have been easy for you.', 'It was agony. Physically painful. Don’t tell anyone.'],
    ['Joking', 'Sorry, the line’s bad. Could you say that twice?', 'Not a chance. You heard. You absolutely heard.'],
    ['Cold', 'An apology doesn’t fix my car.', 'No. It doesn’t. I thought it might fix something else. My mistake.'],
  ]),
  x('sorry2', 'sorry', 'I got that wrong. I saw a gap that wasn’t there. Are you alright?', [
    ['Fair', 'I’m fine. It happens. Give me a bit more next time.', 'You’ll get it. I owe you one corner.'],
    ['Warm', 'I’m alright. Are you? You sound rattled.', 'A bit. I don’t like being the one who… never mind. I’m glad you’re fine.'],
    ['Cocky', 'Tell me about the gap again, the imaginary one.', 'Oh, enjoy it. Enjoy it while you can, because that was your only one.'],
  ]),
  // they ran into you, and they are not sorry
  x('shrug1', 'shrug', 'Before you start: you shut the door late. Don’t come crying to me.', [
    ['Blunt', 'You drove into me. Watch it back.', 'I did. I’d do it again.'],
    ['Cold', 'I wasn’t going to call you. You called me.', '…Yeah. Well. Now you know where I stand.'],
    ['Fair', 'I’m not after a fight. Just room.', 'Earn it.'],
  ]),
  x('shrug2', 'shrug', 'Heard you’re telling people I hit you. Poor you.', [
    ['Cocky', 'Didn’t need to tell anyone. They saw you miss.', 'Miss? If I’d meant it you’d still be in the barrier.'],
    ['Joking', 'I’ve told everyone. I’m having shirts made.', 'God, you’re annoying. You were annoying when we were kids, too.'],
    ['Blunt', 'Do it again and I stop being nice.', 'When did you start?'],
  ]),
  // a long, clean fight
  x('clean1', 'clean', 'Alright. I’ll admit it. That was actually fun.', [
    ['Warm', 'Best time I’ve had in a car all season.', 'Yeah? …Me too. Like the old days, when the karts barely had brakes.'],
    ['Cocky', 'Fun for me. You looked like you were working very hard.', 'And there you go, ruining it. Unbelievable.'],
    ['Fair', 'You raced me fair. I noticed.', 'So did you. Don’t expect it every week.'],
  ]),
  x('clean2', 'clean', 'Not one touch. All that, side by side, and not one touch. Who are you and what have you done with the menace I grew up with?', [
    ['Joking', 'The menace is resting. He sends his regards.', 'Tell him I don’t miss him. Much.'],
    ['Warm', 'I trust you out there. Didn’t think I still did.', 'Huh. …Yeah. I left you room I wouldn’t leave anyone else. Don’t make a thing of it.'],
    ['Blunt', 'I don’t need to hit you to beat you.', 'Big words. I like it. Prove it twice.'],
  ]),
  x('clean3', 'clean', 'I keep replaying it. You nearly had me, and then you didn’t, and then you nearly did.', [
    ['Cocky', 'Next time there’s no “nearly”.', 'Good. I’d be disappointed if you gave up.'],
    ['Fair', 'You defended that well. I mean it.', 'Careful. That sounded almost like respect.'],
    ['Warm', 'Come and replay it in person. I’ll bring food.', '…Maybe. Bring a lot of food.'],
  ]),
  // they finished ahead
  x('gloat1', 'gloat', 'Just checking you got home alright. You were a long way back.', [
    ['Cocky', 'Enjoy the view from the front. It’s a short lease.', 'I’ve been signing that lease since we were nine.'],
    ['Fair', 'You were quicker today. Well driven.', 'Oh. I was braced for something nasty. …Thanks.'],
    ['Cold', 'Is that all you wanted?', 'Wow. Lovely talking to you as well.'],
  ]),
  x('gloat2', 'gloat', 'Did you see my last lap? Of course you didn’t. You weren’t close enough.', [
    ['Joking', 'I saw it on the big screen. You looked very brave and very small.', 'Ha! Alright. That one’s good.'],
    ['Blunt', 'My car’s not where yours is yet. It will be.', 'I hope so. Beating you in that thing is getting too easy.'],
    ['Warm', 'I saw it. It was a good one.', 'It was, wasn’t it? …Don’t be nice, I don’t know what to do with it.'],
  ]),
  // you finished ahead
  x('sore1', 'sore', 'Don’t get comfortable. One result is not a career.', [
    ['Cocky', 'Is that what you tell yourself on the drive home?', 'Piss off. Seriously.'],
    ['Fair', 'I know. You’ll be back at me next week.', 'Too right I will.'],
    ['Joking', 'Sorry, I can’t hear you from all the way up here.', 'Hilarious. Truly. Sleep with one eye open.'],
  ]),
  x('sore2', 'sore', 'Fine. You were better. There. Are you happy now?', [
    ['Warm', 'Not if it’s making you miserable. You drove well too.', 'Not well enough. …But thanks. My own lot didn’t even say that.'],
    ['Blunt', 'I’ll be happy when it’s every week.', 'Over my dead body. Or my very damaged car.'],
    ['Cocky', 'Ecstatic. Say it again, slower.', 'Never. Never again. I take it back.'],
  ]),
  // after you hung up on them
  x('hung1', 'hungUp', 'You hung up on me. You don’t get to do that. Not you.', [
    ['Sorry', 'You’re right. That was childish. I’m sorry.', 'It was. …We’ve both had practice.'],
    ['Cold', 'I didn’t have anything to say to you. Still don’t.', 'Then listen. I’m going to be in front of you all season, and you’ll have plenty.'],
    ['Joking', 'Bad signal. Very sudden, very convenient signal.', 'Liar. You always did that thing with your voice when you lied.'],
  ]),
  x('hung2', 'hungUp', 'If you put the phone down on me again I’ll come round and say it through your door.', [
    ['Fair', 'I was angry. I’m not now. Say what you need to.', 'What I need is for you to take this seriously. All of it. Us included.'],
    ['Cocky', 'Bring snacks. It’ll be a long wait.', 'You are the most infuriating person alive.'],
    ['Warm', 'My door’s open. It always was.', '…Don’t say things like that to me when I’m trying to be angry.'],
  ]),
  // nothing happened on track: they ring anyway
  x('bitter1', 'quietBitter', 'No reason. I just wanted you to know I haven’t forgotten any of it.', [
    ['Blunt', 'Neither have I.', 'Good. Then we understand each other.'],
    ['Sorry', 'I know. I wish I could take some of it back.', '…Do you? Because you’ve never once said which bits.'],
    ['Cold', 'You need a hobby.', 'I’ve got one. It’s you finishing behind me.'],
  ]),
  x('bitter2', 'quietBitter', 'A reporter asked me about you today. I told them what I think of your driving. Thought you should hear it from me first: it’s shit.', [
    ['Cocky', 'Flattering that you can’t stop talking about me.', 'Don’t flatter yourself. They asked.'],
    ['Fair', 'Say what you like. I’d rather settle it on the road.', 'Fine. The road it is.'],
    ['Blunt', 'That’s low, even for you.', 'You taught me low. Remember?'],
  ]),
  x('quiet1', 'quietSharp', 'Still going, then? I half expected the old man’s team to have folded by now.', [
    ['Cocky', 'Still here. Still annoying you.', 'Unfortunately.'],
    ['Joking', 'Held together with tape and spite.', 'That’s the most honest thing you’ve ever said.'],
    ['Cold', 'Don’t talk about him.', 'Alright. Alright, touchy. No offence to the old man.'],
  ]),
  x('quiet2', 'quietSharp', 'What are you running for gearing round {circuit}? Asking for a friend.', [
    ['Blunt', 'Like I’d tell you.', 'Worth a try. You told me everything once.'],
    ['Joking', 'Your friend can ask my mechanic. She bites.', 'I’ve met her. She does.'],
    ['Warm', 'Come by the garage and I’ll show you.', 'You’re serious? …I might. Don’t tell my team.'],
  ]),
  x('warm1', 'quietWarm', 'I drove past the old kart shed. Roof’s gone. Don’t know why I’m telling you that.', [
    ['Warm', 'Because nobody else would get it.', 'Yeah. That’s it exactly. Night.'],
    ['Joking', 'Good. It leaked on me for six years.', 'It leaked on both of us, you baby.'],
    ['Fair', 'We had some good days there.', 'We did. Before all this.'],
  ]),
  x('warm2', 'quietWarm', 'Rough week. You ever wonder if you’re actually any good, or just stubborn?', [
    ['Warm', 'All the time. For what it’s worth, you’re good. Annoyingly good.', '…I needed that more than I’d like. Thank you.'],
    ['Blunt', 'You’re both. So am I.', 'That’ll do. Yeah. That’ll do.'],
    ['Cocky', 'No. Never. You should, though.', 'You absolute arse. …Alright, that did cheer me up.'],
  ]),
];

/** what a reply does, given who was really at fault and how they are feeling */
export function effect(tone: Tone, fault: Blame, mood: Mood, deny = false): Shift {
  const e: Shift = tone === 'Cocky' ? { rivalry: 6, resentment: 8, respect: 2, friendship: -5 }
    : tone === 'Blunt' ? { rivalry: 2, resentment: 2, respect: 5, trust: 1 }
    : tone === 'Fair' ? { respect: 2, trust: 4, resentment: -4 }
    : tone === 'Sorry' ? (fault === 'you' ? { resentment: -14, trust: 10, respect: 2, friendship: 3 } : fault === 'unsure' ? { resentment: -9, trust: 3, respect: -4 } : fault === 'them' ? { resentment: -3, respect: -8 } : { resentment: -6, friendship: 2 })
    : tone === 'Warm' ? (mood === 'bitter' ? { friendship: 1, resentment: -2 } : { friendship: 7, resentment: -5, trust: 2, attraction: 2 })
    : tone === 'Joking' ? (mood === 'bitter' ? { resentment: 6, respect: -2 } : { friendship: 5, resentment: -3, attraction: 1 })
    : { rivalry: 3, friendship: -5, respect: 1 };
  // they know what happened: saying otherwise costs trust
  if (deny && fault === 'you') { e.trust = (e.trust ?? 0) - 8; e.resentment = (e.resentment ?? 0) + 5; }
  return e;
}

/** where a memory or a call happened */
const here = (w: World, circuit = '', round = '') => ({ season: currentSeason(w).year, circuit, round });
const fill = (text: string, m?: Memory) => text.replaceAll('{circuit}', m?.circuit || 'the last race').replaceAll('{round}', m?.round || 'the last round');

export interface RaceNews { circuit: string; round: string; /** null when the rival was not in that race */ together: { incident: Incident | null; watched: number; place: number | null; theirPlace: number | null } | null }
const CLEAN_FIGHT = 20; // seconds running together without touching

/** After the player's race: what the rival now remembers, and whether they pick up the phone about it. */
export function afterRace(w: World, news: RaceNews): Topic | null {
  const id = w.rivalId!, b = bondOf(w, id), at = here(w, news.circuit, news.round), roll = rng(w.seed, 'call', gapOf(w), news.round);
  if (b.call) { remember(b, { kind: 'ignored', fault: 'none', ...at }); delete b.call; }
  const hungUp = b.memories[b.memories.length - 1]?.kind === 'hungUp' || b.memories[b.memories.length - 1]?.kind === 'ignored';
  const t = news.together, inc = t?.incident ?? null;
  let memory: Memory | undefined, topic: Topic | null = null, chance = 0;
  if (inc) {
    memory = remember(b, { kind: 'contact', fault: inc.fault, ...at, ...(inc.heavy ? { heavy: true as const } : {}), ...(inc.spun ? { spun: true as const } : {}), ...(inc.wall ? { wall: true as const } : {}) });
    const big = inc.heavy || inc.spun || inc.wall;
    if (inc.fault === 'you') { topic = 'blame'; chance = big ? 1 : 0.6; }
    else if (inc.fault === 'unsure') { topic = 'unsure'; chance = big ? 0.9 : 0.4; }
    else { topic = moodOf(b) !== 'bitter' && (b.feel.trust >= 22 || b.feel.friendship >= 35) ? 'sorry' : 'shrug'; chance = big ? 0.85 : 0.4; }
  } else {
    shift(b, { resentment: -4, trust: 2 }); // a race without trouble cools things a little
    if (t && t.watched >= CLEAN_FIGHT) { memory = remember(b, { kind: 'cleanFight', fault: 'none', ...at }); topic = 'clean'; chance = 0.85; }
    else if (t && t.place && t.theirPlace && Math.abs(t.place - t.theirPlace) <= 4) { const won = t.place < t.theirPlace; memory = remember(b, { kind: won ? 'youBeat' : 'theyBeat', fault: 'none', ...at }); topic = won ? 'sore' : 'gloat'; chance = 0.55; }
  }
  if (roll() >= chance) topic = null;
  if (hungUp && !inc) topic = 'hungUp';
  if (!topic && roll() < 0.3) topic = quietTopic(moodOf(b));
  return topic && ring(w, topic, memory?.id) ? topic : null;
}
export const quietTopic = (m: Mood): Topic => (m === 'bitter' ? 'quietBitter' : m === 'warm' ? 'quietWarm' : 'quietSharp');

/** They ring about `topic`, if there is anything left to say about it. */
export function ring(w: World, topic: Topic, memory?: number): boolean {
  const b = bondOf(w, w.rivalId!), fresh = EXCHANGES.filter((e) => e.topic === topic && !b.said.includes(e.id));
  if (!fresh.length) return false;
  b.call = { script: fresh[Math.floor(rng(w.seed, 'which', gapOf(w), topic)() * fresh.length)].id, ...(memory ? { memory } : {}) };
  return true;
}

/** The call that is waiting, with its words filled in. */
export function incoming(w: World) {
  const b = w.rivalId ? bondOf(w, w.rivalId) : null, e = b?.call && EXCHANGES.find((x) => x.id === b.call!.script);
  if (!b || !e) return null;
  const m = b.memories.find((x) => x.id === b.call!.memory);
  return { id: e.id, open: fill(e.open, m), replies: e.replies.map((r) => ({ tone: r.tone, text: fill(r.text, m) })) };
}

/** The player answers with reply `n`, or hangs up (-1). Returns what comes back down the line. */
export function answer(w: World, n: number): string {
  const b = bondOf(w, w.rivalId!), e = EXCHANGES.find((x) => x.id === b.call?.script);
  if (!e) return '';
  const m = b.memories.find((x) => x.id === b.call!.memory), mood = moodOf(b), at = here(w, m?.circuit, m?.round), r = e.replies[n];
  b.said.push(e.id); delete b.call; b.talked = gapOf(w);
  if (!r) { shift(b, { resentment: 8, respect: -4, trust: -3, friendship: -4 }); remember(b, { kind: 'hungUp', fault: 'none', ...at }); b.last = fill(e.open, m); return ''; }
  const fault = m?.kind === 'contact' ? m.fault : 'none';
  shift(b, effect(r.tone, fault, mood, r.deny));
  if (m) m.settled = r.tone === 'Sorry' ? 'apology' : 'argued';
  if (r.tone === 'Sorry' && fault !== 'none') remember(b, { kind: 'apology', fault: 'none', ...at });
  else if (r.tone === 'Cocky' || r.tone === 'Cold') remember(b, { kind: 'insult', fault: 'none', ...at });
  else if (r.tone === 'Warm' && mood !== 'bitter') remember(b, { kind: 'kind', fault: 'none', ...at });
  return (b.last = fill(r.back, m));
}
/** they rang and the player would not take it */
export function decline(w: World) {
  const b = bondOf(w, w.rivalId!); if (!b.call) return;
  const m = b.memories.find((x) => x.id === b.call!.memory);
  b.said.push(b.call.script); delete b.call; b.talked = gapOf(w); remember(b, { kind: 'ignored', fault: 'none', ...here(w, m?.circuit, m?.round) });
}

// ---- the player rings them ------------------------------------------------------------------
export type Opener = 'talk' | 'needle' | 'amends' | 'checkIn';
export const OPENERS: { id: Opener; tone: Tone; text: string; back: Record<Mood, string> }[] = [
  { id: 'talk', tone: 'Fair', text: 'Can we talk about how we’ve been racing each other?', back: {
    bitter: 'Now you want to talk. After all that. No. Not today.',
    sharp: 'Go on, then. …Alright. You leave me a car’s width and I’ll think about doing the same.',
    warm: 'Sure. Honestly? I like racing you more than anyone. Don’t ruin it.' } },
  { id: 'needle', tone: 'Cocky', text: 'Just making sure you’ve recovered from staring at the back of my car.', back: {
    bitter: 'You ring me to say that? You’re going to regret this number.',
    sharp: 'Laugh it up. I’ve got your braking points memorised.',
    warm: 'Ha. You’re such a child. See you on the grid, child.' } },
  { id: 'amends', tone: 'Sorry', text: 'I don’t want it like this between us. I’m sorry for my part.', back: {
    bitter: 'Your part. …It’s a start. It’s not enough, but it’s a start.',
    sharp: 'Where’s this coming from? …No, don’t explain. I heard you.',
    warm: 'You daft thing. We’re alright. We were always going to be alright.' } },
  { id: 'checkIn', tone: 'Warm', text: 'No reason. I wanted to see how you are.', back: {
    bitter: 'Don’t. You don’t get to ask me that.',
    sharp: 'Suspicious. But fine. Tired, if you want to know. You?',
    warm: 'Better now someone’s asked. Stay on a while, tell me something that isn’t about cars.' } },
];
export const talkedThisGap = (w: World) => bondOf(w, w.rivalId!).talked === gapOf(w);
const askKey = (o: Opener, m: Mood) => `ask:${o}:${m}`;
/** ways in that would get something new back */
export function openers(w: World) {
  const b = bondOf(w, w.rivalId!), mood = moodOf(b);
  return OPENERS.filter((o) => !b.said.includes(askKey(o.id, mood)));
}
/** One conversation a gap: the player starts it. */
export function ask(w: World, which: Opener): string {
  const b = bondOf(w, w.rivalId!), mood = moodOf(b), o = openers(w).find((x) => x.id === which);
  if (!o || b.talked === gapOf(w)) return '';
  const m = [...b.memories].reverse().find((x) => x.kind === 'contact' && !x.settled), at = here(w, m?.circuit, m?.round);
  b.said.push(askKey(o.id, mood)); b.talked = gapOf(w); delete b.call;
  shift(b, effect(o.tone, m ? m.fault : 'none', mood));
  if (which === 'amends') { if (m) m.settled = 'apology'; remember(b, { kind: 'apology', fault: 'none', ...at }); }
  else if (which === 'needle') remember(b, { kind: 'insult', fault: 'none', ...at });
  else if (mood !== 'bitter') remember(b, { kind: 'kind', fault: 'none', ...at });
  return (b.last = o.back[mood]);
}
