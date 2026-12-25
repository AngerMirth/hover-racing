/**
 * A call as a conversation: what they say, what you can say, the face each reply would put on them, and where it goes next.
 * The first exchange is the one in calls.ts. After it come up to two more turns, chosen by how heated things have become.
 * Every line is written by hand and a turn is heard at most once in a career.
 */
import * as C from './calls.ts';
import { bondOf, moodOf, remember, shift, type Shift } from './people.ts';
import { currentSeason } from './advance.ts';
import { rng } from './rng.ts';
import type { Emotion } from '../art/expression.ts';
import type { World } from './types.ts';

export interface Choice { tone: C.Tone | 'Silent'; text: string; preview: Emotion }
export interface Turn { line: string; emotion: Emotion; choices: Choice[] }
export interface Result { back: string; emotion: Emotion; next: Turn | null; /** when the call is over: how it ended, and any last words */ end: { status: string; line?: string; emotion?: Emotion } | null }
export interface Talk { /** how heated (-3) or close (+3) it is right now */ vibe(): number; first: Turn; pick(i: number): Result }

/** how much a change in feelings pleases them, in one number */
export const warmth = (e: Shift) => (e.friendship ?? 0) + (e.trust ?? 0) + 0.5 * (e.respect ?? 0) - (e.resentment ?? 0);
/** the face a reply puts on them: the same answer is used for the preview and for what really happens */
export function reaction(tone: C.Tone | 'Silent', e: Shift, temp: number, atFault = false): Emotion {
  const w = warmth(e);
  if (tone === 'Silent') return temp > 0.5 ? 'hurt' : temp > -1.5 ? 'cold' : 'furious';
  if (tone === 'Sorry' && atFault && temp <= -1) return 'surprised';
  if (w >= 8) return tone === 'Joking' ? 'amused' : temp >= 0.8 ? 'warm' : temp <= -1.5 ? 'grudging' : 'softening';
  if (w >= 0) return tone === 'Joking' ? 'amused' : temp >= 1.5 ? 'softening' : temp <= -1 ? 'skeptical' : 'neutral';
  if (tone === 'Cocky' && temp >= 1) return 'amused';
  if (w > -7) return tone === 'Cold' && temp > 0 ? 'hurt' : temp <= -1 ? 'angry' : 'skeptical';
  return temp <= -1 ? 'furious' : temp >= 1.5 ? 'hurt' : 'angry';
}
const clamp = (x: number) => Math.max(-3, Math.min(3, x));

type Line = [C.Tone, string, string, Emotion?];
export interface Beat { id: string; heat: 'hot' | 'mid' | 'soft'; line: string; face: Emotion; replies: Line[]; /** only makes sense on a call about contact */ crash?: true }
const b = (id: string, heat: Beat['heat'], face: Emotion, line: string, replies: Line[], crash?: true): Beat => ({ id, heat, line, face, replies, ...(crash ? { crash } : {}) });
export const BEATS: Beat[] = [
  b('h1', 'hot', 'furious', 'No. Don’t you dare wrap it up there. Do you have any idea what one race like that costs me?', [
    ['Sorry', 'Tell me. Properly. I’m listening.', 'A month of my crew’s weekends. That’s what. …Thank you for asking.'],
    ['Blunt', 'Same as it costs me.', 'You’ve got a family name propping you up. I’ve got an invoice.'],
    ['Cold', 'Not my problem.', 'It will be. I promise you it will be.'],
  ], true),
  b('h2', 'hot', 'angry', 'You used to be careful. When did you turn into one of them?', [
    ['Fair', 'I’m racing harder. So are you. Neither of us is nine any more.', 'At nine you’d have stopped to see if I was alright.'],
    ['Cocky', 'When I started winning.', 'Winning. Listen to yourself. You sound like every prat we used to laugh at.'],
    ['Warm', 'I haven’t changed as much as you think.', 'Then drive like it. That’s all I’m asking.'],
  ]),
  b('h3', 'hot', 'cold', 'I could make life very hard for you out there, you know. I’ve been choosing not to.', [
    ['Cold', 'Stop choosing, then. See how it goes for you.', 'Alright. Remember you asked.'],
    ['Fair', 'And I’ve been doing the same. Let’s both keep choosing.', 'Hm. A truce. A small, suspicious one.'],
    ['Joking', 'That was you being nice? Blimey.', 'You have no idea how nice. None.'],
  ]),
  b('h4', 'hot', 'hurt', 'You know what the worst part is? I defended you. In the paddock. I said you weren’t like that.', [
    ['Sorry', 'I made a liar of you. I’m sorry.', 'Yeah. You did. …Don’t do it twice.'],
    ['Warm', 'You defended me?', 'Don’t make it a thing. I’m regretting it already.'],
    ['Cocky', 'Nobody asked you to.', 'No. Nobody did. Won’t happen again.'],
  ]),
  b('h5', 'hot', 'angry', 'Go on then. Tell me it’s all my fault. You’ve been dying to.', [
    ['Blunt', 'Some of it is.', '…Some. Fine. I’ll take some.'],
    ['Cocky', 'All of it. Every bit. Since the karts.', 'There we are. That’s the one I was waiting for.'],
    ['Fair', 'It isn’t. It isn’t all mine either.', 'That’s annoyingly reasonable of you.'],
  ], true),
  b('h6', 'hot', 'furious', 'My mum asked if you and I were still friends. I didn’t know what to tell her.', [
    ['Warm', 'Tell her yes. Tell her we’re having a bad season.', '…A bad season. Alright. I can say that to her.'],
    ['Cold', 'Tell her the truth.', 'I will. She’ll be gutted. She liked you best.'],
    ['Joking', 'Tell her I still owe her for all those sandwiches.', 'You owe her about four hundred. …Don’t make me laugh, I’m not done being angry.'],
  ]),
  b('m1', 'mid', 'skeptical', 'Before you go. Are you actually enjoying this? Racing against me, I mean.', [
    ['Warm', 'More than anything else out there.', 'Huh. …Me too. Forget I asked.'],
    ['Cocky', 'I enjoy the view in my mirrors.', 'Enjoy it while it lasts. It never does.'],
    ['Blunt', 'Some days.', 'Honest. I’ll give you some days.'],
  ]),
  b('m2', 'mid', 'neutral', 'What’s the old man say about me? He used to sneak me toffees.', [
    ['Fair', 'He says you’re quick and you lift too late.', 'He’s watched me? …Still can’t argue with him.'],
    ['Joking', 'He wants the toffees back.', 'He can have the wrappers.'],
    ['Cold', 'He doesn’t mention you.', 'Right. No. Why would he.', 'hurt'],
  ]),
  b('m3', 'mid', 'smug', 'Word is your team’s held together with spare parts and good intentions.', [
    ['Cocky', 'And we’re still in your way.', 'Regrettably. Extremely regrettably.'],
    ['Blunt', 'We’re managing.', 'Good. I don’t want to beat a team that isn’t there.', 'softening'],
    ['Joking', 'The good intentions ran out. It’s just the spare parts now.', 'That explains the noise it makes.'],
  ]),
  b('m4', 'mid', 'grudging', 'That line you took through the fast stuff. Where did you learn that?', [
    ['Warm', 'From following you, mostly.', 'Don’t. …That’s a horrible thing to say to someone who wants to hate you.'],
    ['Cocky', 'Natural gift. You wouldn’t understand.', 'I withdraw the question.'],
    ['Fair', 'Trial and error. Plenty of error.', 'I saw some of the error. It was beautiful.'],
  ]),
  b('m5', 'mid', 'skeptical', 'If I leave you a gap at the next one, are you going to be sensible with it?', [
    ['Fair', 'If it’s there, I’ll take it cleanly.', 'Cleanly. I’m writing that word down.'],
    ['Cocky', 'I’m going to take it and the one after.', 'Then there won’t be one. Well done.'],
    ['Joking', 'Define sensible.', 'Not you. Anything that isn’t you.'],
  ]),
  b('m6', 'mid', 'neutral', 'Do you still think about that day on the back-country road?', [
    ['Sorry', 'All the time. I wish it had gone differently for you.', 'You’ve never said that before. I don’t know what to do with it.', 'surprised'],
    ['Blunt', 'You made a mistake. It happens.', 'It happens. Easy to say from the car that finished.', 'cold'],
    ['Warm', 'I think about how you got out and shouted at me. I was so relieved.', 'Relieved? …You daft thing. I was fine.', 'softening'],
  ]),
  b('s1', 'soft', 'softening', 'Stay on a minute. It’s been a long time since we just talked.', [
    ['Warm', 'I’ve missed it.', '…Yeah. I’m not saying it back. You can assume.', 'warm'],
    ['Joking', 'You’ll want to talk about tyres. We don’t even have tyres.', 'I’d make something up. I’d be very convincing.'],
    ['Blunt', 'I’ve got an early one.', 'Course you have. Another time.', 'hurt'],
  ]),
  b('s2', 'soft', 'warm', 'Remember the night we tried to tune that kart with your mechanic’s good spanners?', [
    ['Joking', 'She still hasn’t found the ten mil.', 'It’s in my toolbox. Take that to your grave.'],
    ['Warm', 'Best night of that whole summer.', 'It was, wasn’t it. We had no idea.'],
    ['Cocky', 'I remember who broke the kart.', 'It was a structural weakness and you know it.'],
  ]),
  b('s3', 'soft', 'softening', 'Can I say something and you not use it against me? I get scared out there sometimes.', [
    ['Warm', 'So do I. Anyone who says they don’t is lying.', 'Alright. Good. I thought it was just me.', 'warm'],
    ['Fair', 'Then we look after each other. Race hard, leave room.', 'Race hard, leave room. Deal.'],
    ['Cocky', 'Then slow down and let me past.', 'I tell you one thing. One thing.', 'hurt'],
  ]),
  b('s4', 'soft', 'amused', 'If you ever tell anyone I enjoyed this call, I’ll deny it under oath.', [
    ['Joking', 'I’m putting it on a shirt.', 'I’ll buy one. To burn.'],
    ['Warm', 'Your secret’s safe with me.', 'Weirdly, I know it is.', 'warm'],
    ['Blunt', 'Nobody would believe me.', 'True. That’s what I’m counting on.'],
  ]),
  b('s5', 'soft', 'warm', 'When you get to the top, you’ll still pick up, won’t you? If I’m not there with you?', [
    ['Warm', 'You’ll be there. But yes. Always.', '…Right. Good. Shut up now.', 'softening'],
    ['Joking', 'I’ll have my people call your people.', 'You haven’t got people. You’ve got an old man and a van.'],
    ['Fair', 'I’m not going up without you chasing me.', 'Then you’d better keep looking back.'],
  ]),
  b('s6', 'soft', 'softening', 'There’s a place by the pit gate that does terrible noodles. After the next one?', [
    ['Warm', 'You’re on. You’re buying.', 'Winner buys. So start saving, or don’t.', 'amused'],
    ['Fair', 'If we both get through it in one piece.', 'One piece each. I’ll hold you to that.'],
    ['Cold', 'Let’s not make this something it isn’t.', 'Sure. Yeah. No, you’re right.', 'hurt'],
  ]),
];
/** their last word, by how it has gone */
const CLOSERS: Record<Beat['heat'], [Emotion, string][]> = {
  hot: [['cold', 'We’re done here.'], ['angry', 'See you at the first corner.'], ['furious', 'Don’t ring me.'], ['cold', 'Watch your mirrors.'], ['angry', 'Unbelievable. Honestly.']],
  mid: [['neutral', 'Right. I’ve got things to do.'], ['smug', 'Try to keep up.'], ['neutral', 'Later, then.'], ['skeptical', 'We’ll see, won’t we.'], ['smug', 'Get some sleep. You’ll need it.']],
  soft: [['warm', 'Night, you.'], ['softening', 'Drive safe. I mean it.'], ['amused', 'Alright, clear off.'], ['warm', 'Good to hear your voice.'], ['softening', 'Don’t be a stranger.']],
};
/** an answer that already ends the call: nothing follows it */
const GOODBYE = /See you|\bNight[.,]|Fine by me|Another time/;
const heatOf = (temp: number): Beat['heat'] => (temp <= -1.2 ? 'hot' : temp >= 1 ? 'soft' : 'mid');
const OPENING: Record<C.Topic, [number, Emotion]> = {
  blame: [-2, 'angry'], unsure: [-1.2, 'skeptical'], sorry: [-0.2, 'hurt'], shrug: [-1, 'smug'], clean: [1, 'amused'], gloat: [-0.3, 'smug'],
  sore: [-1.2, 'angry'], hungUp: [-1.8, 'hurt'], quietBitter: [-2, 'cold'], quietSharp: [-0.2, 'neutral'], quietWarm: [1.8, 'softening'],
};
const startTemp = (w: World, base: number) => { const m = moodOf(bondOf(w, w.rivalId!)); return clamp(base + (m === 'bitter' ? -0.8 : m === 'warm' ? 0.8 : 0)); };
const scaled = (e: Shift, k: number) => Object.fromEntries(Object.entries(e).map(([key, v]) => [key, Math.round(v * k)])) as Shift;

/** the turns after the first, shared by their calls and yours */
function follow(w: World, state: { temp: number; turns: number }, name: string, crash = false) {
  const bond = bondOf(w, w.rivalId!);
  function nextTurn(): Turn | null {
    if (state.turns >= 2) return null;
    const fresh = BEATS.filter((x) => x.heat === heatOf(state.temp) && (crash || !x.crash) && !bond.said.includes(x.id));
    if (!fresh.length) return null;
    const beat = fresh[Math.floor(rng(w.seed, 'beat', String(bond.said.length), beatKey(state.turns))() * fresh.length)];
    bond.said.push(beat.id); state.turns++;
    const effects = beat.replies.map(([tone]) => scaled(C.effect(tone, 'none', moodOf(bond)), 0.6));
    const shown = beat.replies.map(([tone, , , face], i) => face ?? reaction(tone, effects[i], state.temp));
    const hang: Shift = { resentment: 5, respect: -2, trust: -2, friendship: -2 }, hangFace = reaction('Silent', hang, state.temp);
    pending = (i: number) => {
      const r = beat.replies[i], e = r ? effects[i] : hang;
      shift(bond, e); state.temp = clamp(state.temp + warmth(e) / 9);
      if (!r) { remember(bond, { kind: 'hungUp', fault: 'none', season: currentSeason(w).year, circuit: '', round: '' }); return { back: '', emotion: hangFace, next: null, end: { status: 'You hung up.' } }; }
      bond.last = r[2];
      return after(r[2], shown[i], warmth(e));
    };
    return { line: beat.line, emotion: beat.face, choices: [...beat.replies.map(([tone, text], i): Choice => ({ tone, text, preview: shown[i] })), { tone: 'Silent', text: 'Hang up without a word', preview: hangFace }] };
  }
  /** what happens once they have answered: they hang up on you, carry on, or say goodbye */
  function after(back: string, emotion: Emotion, warmed: number): Result {
    if (state.temp <= -2.5 && warmed <= -6) return { back, emotion, next: null, end: { status: `${name} hung up on you.`, emotion: 'furious' } };
    const next = GOODBYE.test(back) ? null : nextTurn(); if (next) return { back, emotion, next, end: null };
    const fresh = CLOSERS[heatOf(state.temp)].map((c, i) => [`bye:${heatOf(state.temp)}:${i}`, ...c] as const).filter(([id]) => !bond.said.includes(id));
    if (!fresh.length) return { back, emotion, next: null, end: { status: 'Call ended.' } };
    const [id, face, line] = fresh[0]; bond.said.push(id);
    return { back, emotion, next: null, end: { status: 'Call ended.', line, emotion: face } };
  }
  let pending: (i: number) => Result = () => ({ back: '', emotion: 'neutral', next: null, end: { status: 'Call ended.' } });
  return { after, later: (i: number) => pending(i) };
}
const beatKey = (n: number) => `turn${n}`;

/** They are ringing: the call that is waiting (null when there is none). */
export function theirCall(w: World, name: string): Talk | null {
  const waiting = C.incoming(w); if (!waiting) return null;
  const bond = bondOf(w, w.rivalId!), x = C.EXCHANGES.find((e) => e.id === waiting.id)!;
  const fault = (() => { const m = bond.memories.find((m) => m.id === bond.call!.memory); return m?.kind === 'contact' ? m.fault : 'none' as const; })();
  const [base, face] = OPENING[x.topic], state = { temp: startTemp(w, base), turns: 0 }, more = follow(w, state, name, ['blame', 'unsure', 'sorry', 'shrug'].includes(x.topic));
  const emotion: Emotion = x.topic === 'blame' && state.temp <= -2.5 ? 'furious' : face;
  const effects = x.replies.map((r) => C.effect(r.tone, fault, moodOf(bond), r.deny));
  const shown = x.replies.map((r, i) => reaction(r.tone, effects[i], state.temp, fault === 'you' && !r.deny));
  const hang: Shift = { resentment: 8, respect: -4, trust: -3, friendship: -4 }, hangFace = reaction('Silent', hang, state.temp);
  let opened = false;
  return {
    vibe: () => state.temp,
    first: { line: waiting.open, emotion, choices: [...waiting.replies.map((r, i): Choice => ({ tone: r.tone, text: r.text, preview: shown[i] })), { tone: 'Silent', text: 'Hang up without a word', preview: hangFace }] },
    pick(i) {
      if (opened) return more.later(i);
      opened = true;
      const r = x.replies[i], e = r ? effects[i] : hang;
      const back = C.answer(w, r ? i : -1); state.temp = clamp(state.temp + warmth(e) / 9);
      return r ? more.after(back, shown[i], warmth(e)) : { back: '', emotion: hangFace, next: null, end: { status: 'You hung up.' } };
    },
  };
}

/** You are ringing them: the ways you can open (null when there is nothing new to say, or you have spoken already). */
export function yourCall(w: World, name: string): Talk | null {
  const ways = C.openers(w); if (C.talkedThisGap(w) || !ways.length) return null;
  const bond = bondOf(w, w.rivalId!), mood = moodOf(bond), state = { temp: startTemp(w, 0) * 1.5, turns: 0 }, more = follow(w, state, name);
  const fault = (() => { const m = [...bond.memories].reverse().find((m) => m.kind === 'contact' && !m.settled); return m ? m.fault : 'none' as const; })();
  const effects = ways.map((o) => C.effect(o.tone, fault, mood)), shown = ways.map((o, i) => reaction(o.tone, effects[i], state.temp, fault === 'you'));
  let opened = false;
  return {
    vibe: () => state.temp,
    first: { line: '', emotion: state.temp <= -1.2 ? 'cold' : state.temp >= 1 ? 'softening' : 'neutral', choices: ways.map((o, i): Choice => ({ tone: o.tone, text: o.text, preview: shown[i] })) },
    pick(i) {
      if (opened) return more.later(i);
      opened = true;
      const back = C.ask(w, ways[i].id); state.temp = clamp(state.temp + warmth(effects[i]) / 9);
      return more.after(back, shown[i], warmth(effects[i]));
    },
  };
}
