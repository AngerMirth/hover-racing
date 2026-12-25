/**
 * The phone. An icon that rings when someone wants you; answer it or don't. With several calls waiting you pick one, deal with it, hang up and pick the next.
 * On a call the other person is there, live: their face follows the conversation, and resting on a reply shows how they would take it.
 * Every reply shows its tone, and saying nothing (hanging up, or letting it go) is always a choice with its own consequences.
 */
import * as C from '../world/calls.ts';
import { theirCall, yourCall, type Choice, type Result, type Talk, type Turn } from '../world/talk.ts';
import { TEST_CALLERS, TRIAL_CALLER, testCall, type TestCaller } from '../world/testcalls.ts';
import { standing, bondOf, moodOf } from '../world/people.ts';
import { createLiveFace } from './liveface.ts';
import type { Emotion } from '../art/expression.ts';
import type { AvatarLook } from '../art/people.ts';
import type { SaveGame } from '../core/types.ts';

export interface PhoneDeps {
  save(): SaveGame; changed(): void; opened(): void; closed(): void;
  /** how each caller looks (the mechanic has her own built-in look: undefined) */
  look(who: 'rival' | 'owner' | 'mechanic'): AvatarLook | undefined;
  /** a small still picture, for the list of calls */
  still(who: 'rival' | 'owner' | 'mechanic'): HTMLCanvasElement | null;
}
type Who = 'rival' | TestCaller['id'];

export function createPhone(d: PhoneDeps) {
  const wrap = document.createElement('div'); wrap.id = 'phone'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Phone');
  wrap.innerHTML = '<div class="panel ph" tabindex="-1"><div class="ph-person"><div class="ph-screen"></div><b></b><small></small></div><div class="ph-talk"><div class="ph-log" aria-live="polite"></div><div class="ph-replies"></div><p class="ph-hint" hidden></p></div></div>';
  document.body.append(wrap);
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => wrap.querySelector(q) as T;
  const face = createLiveFace(); $('.ph-screen').append(face.canvas);
  let tests: TestCaller['id'][] = [], run = 0, resting: Emotion = 'neutral', skip: (() => void) | null = null;
  const timers = new Set<number>();
  const later = (ms: number, f: () => void) => { const id = window.setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); };
  const world = () => d.save().world!;
  const rivalName = () => (world()?.rivalId ? world().drivers[world().rivalId!].name : '');
  const rivalWaiting = () => !!(d.save().world?.rivalId && C.incoming(world()));
  const callers = (): Who[] => [...(rivalWaiting() ? ['rival' as const] : []), ...tests];
  const info = (who: Who) => (who === 'rival' ? { name: rivalName(), role: 'Your childhood rival' } : [...TEST_CALLERS, TRIAL_CALLER].find((c) => c.id === who)!);
  const isOpen = () => !wrap.hidden;
  function reset() { run++; skip = null; for (const id of timers) clearTimeout(id); timers.clear(); }
  function close() { if (!isOpen()) return; reset(); face.stop(); wrap.hidden = true; (document.activeElement as HTMLElement | null)?.blur(); d.closed(); }
  function show() { if (!isOpen()) { wrap.hidden = false; d.opened(); } $('.ph').focus(); }

  /** a clean screen: the person on the left (or nobody, for the list) */
  function page(who: Who | null, status: string) {
    reset(); $('.ph').classList.toggle('list', !who); $('.ph-log').replaceChildren(); $('.ph-replies').replaceChildren(); $('.ph-hint').hidden = true;
    if (who) { $('.ph-person b').textContent = info(who).name; $('.ph-person small').textContent = status; }
    show(); if (who) face.show(who === 'rival' ? `rival:${JSON.stringify(d.look(who))}` : who, who === 'trial' ? undefined : d.look(who)); else face.stop();
  }
  function vibe(temp: number) {
    const k = Math.max(-1, Math.min(1, temp / 2.5)), to = k < 0 ? [126, 40, 44] : [170, 120, 52], base = [88, 101, 128];
    $('.ph').style.setProperty('--vibe', `rgb(${base.map((v, i) => Math.round(v + (to[i] - v) * Math.abs(k))).join(',')})`);
  }
  function feel(e: Emotion) { resting = e; face.feel(e); }
  function button(text: string, act: () => void, cls = '', tone = '') {
    const b = document.createElement('button'); b.className = cls;
    if (tone) { const i = document.createElement('i'); i.textContent = tone; b.append(i); }
    b.append(text); b.onclick = act; $('.ph-replies').append(b); return b;
  }
  /** a line in the conversation; theirs are spoken a letter at a time (click to hurry them) */
  function write(who: 'them' | 'you' | 'note', text: string, then?: () => void) {
    const log = $('.ph-log'), p = document.createElement('p'); p.className = who; log.querySelectorAll('.now').forEach((x) => x.classList.remove('now'));
    if (who === 'them') p.classList.add('now'); log.append(p);
    const full = who === 'them' ? `“${text}”` : text, token = run;
    if (who !== 'them') { p.textContent = full; log.scrollTop = log.scrollHeight; then?.(); return; }
    let n = 0; face.talk(full.length / 42);
    // the words not yet spoken are there but unseen, so the line takes its final shape at once and nothing is pushed around as it is typed
    const said = document.createTextNode(''), rest = document.createElement('span'); rest.className = 'rest'; rest.textContent = full; p.append(said, rest); log.scrollTop = log.scrollHeight;
    const done = () => { if (token !== run || n < 0) return; n = -1; skip = null; p.textContent = full; face.talk(0); log.scrollTop = log.scrollHeight; then?.(); };
    skip = done;
    const step = () => { if (token !== run || n < 0) return; n += 1; said.data = full.slice(0, n); rest.textContent = full.slice(n); if (n >= full.length) done(); else later(24, step); };
    step();
  }
  $('.ph-log').onclick = () => skip?.();

  /** the replies on offer: resting on one shows how they would take it; choosing it locks it in */
  function offer(choices: Choice[], choose: (i: number) => void) {
    const list = $('.ph-replies'), hint = $('.ph-hint'); list.replaceChildren();
    let armed: HTMLButtonElement | null = null;
    hint.hidden = false; hint.textContent = matchMedia('(hover: none)').matches ? 'Tap a reply once to see how they’d take it, again to say it.' : 'Rest on a reply to see how they’d take it.';
    choices.forEach((c, i) => {
      let touch = false;
      const b = button(c.text, () => {
        if (touch && armed !== b) { armed?.classList.remove('armed'); armed = b; b.classList.add('armed'); face.feel(c.preview); hint.textContent = 'Tap it again to say it.'; return; }
        b.classList.remove('armed'); b.classList.add('chosen'); face.feel(c.preview);
        for (const o of list.querySelectorAll('button')) { o.disabled = true; o.onpointerenter = o.onpointerleave = o.onfocus = o.onblur = null; }
        hint.hidden = true; later(520, () => choose(i));
      }, `choice ${c.tone === 'Silent' ? 'quiet' : ''}`, c.tone);
      b.onpointerdown = (e) => { touch = e.pointerType === 'touch'; };
      b.onkeydown = () => { touch = false; };
      b.onpointerenter = (e) => { if (e.pointerType !== 'touch') face.feel(c.preview); };
      b.onfocus = () => face.feel(c.preview);
      b.onpointerleave = b.onblur = () => face.feel(armed ? choices[[...list.children].indexOf(armed)].preview : resting);
    });
    list.scrollTop = 0;
  }
  function putAway(label = 'Hang up') {
    $('.ph-replies').replaceChildren(); $('.ph-hint').hidden = true;
    button(label, close, 'primary').focus();
    const left = callers().length; if (left) write('note', left === 1 ? 'Another call is waiting.' : `${left} more calls are waiting.`);
  }
  function converse(who: Who, talk: Talk) {
    page(who, 'On a call'); vibe(talk.vibe());
    const turn = (t: Turn) => {
      feel(t.emotion); $('.ph-replies').replaceChildren(); $('.ph-hint').hidden = true;
      const ready = () => offer(t.choices, (i) => choose(t.choices[i], talk.pick(i)));
      if (t.line) write('them', t.line, ready); else { write('note', 'What do you open with?'); ready(); }
    };
    const choose = (c: Choice, r: Result) => {
      d.changed(); vibe(talk.vibe());
      $('.ph-replies').replaceChildren();
      write('you', c.tone === 'Silent' ? 'You say nothing.' : c.text);
      const finish = () => {
        const end = r.end!;
        const over = () => { $('.ph-person small').textContent = end.status; write('note', end.status); putAway(); };
        if (end.emotion) feel(end.emotion);
        if (end.line) write('them', end.line, over); else over();
      };
      const carryOn = () => { if (r.next) later(900, () => turn(r.next!)); else later(r.back ? 700 : 150, finish); };
      feel(r.emotion);
      if (r.back) write('them', r.back, carryOn); else carryOn();
    };
    turn(talk.first);
  }
  function answer(who: Who) {
    if (who === 'rival') { const talk = theirCall(world(), rivalName()); if (!talk) return close(); converse(who, talk); d.changed(); return; }
    tests = tests.filter((x) => x !== who); converse(who, testCall(who)); d.changed();
  }
  function decline(who: Who) { if (who === 'rival') C.decline(world()); else tests = tests.filter((x) => x !== who); d.changed(); close(); }

  const mood = (): Emotion => { const m = moodOf(bondOf(world(), world().rivalId!)); return m === 'bitter' ? 'angry' : m === 'warm' ? 'softening' : 'neutral'; };
  function ringing(who: Who) {
    page(who, 'Is calling…'); vibe(0); feel(who === 'rival' ? mood() : 'neutral');
    button('Answer', () => answer(who), 'primary'); button('Decline', () => decline(who)); button('Not now', close, 'quiet');
  }
  function list(waiting: Who[]) {
    page(null, ''); write('note', `${waiting.length} calls waiting`);
    for (const who of waiting) {
      const b = button('', () => answer(who), 'caller'), pic = who === 'trial' ? null : d.still(who), words = document.createElement('span'), n = document.createElement('b'), r = document.createElement('small');
      n.textContent = info(who).name; r.textContent = info(who).role; words.append(n, r); if (pic) b.append(pic); b.append(words);
    }
    button('Not now', close, 'quiet');
  }
  function contact() {
    page('rival', 'Your childhood rival'); vibe(0); feel(mood());
    const w = world(), spoken = C.talkedThisGap(w), ways = C.openers(w);
    write('note', spoken ? 'You have already spoken since the last race.' : !ways.length ? 'There is nothing new to say just now.' : standing(bondOf(w, w.rivalId!))[0]);
    if (!spoken && ways.length) button('Call', () => { const talk = yourCall(world(), rivalName()); if (talk) converse('rival', talk); }, 'primary');
    button('Close', close);
  }
  /** what the icon opens: the calls that are waiting, or their number */
  function open() {
    if (!d.save().world?.rivalId) return;
    const waiting = callers();
    if (waiting.length > 1) list(waiting); else if (waiting.length) ringing(waiting[0]); else contact();
  }
  // while the phone is up nothing else hears the keyboard
  addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(); }
  }, true);
  return {
    open, close, isOpen, waiting: () => (d.save().world ? callers().length : 0),
    /** debug: put a test call from the owner and the mechanic in the queue */
    testCalls() { tests = TEST_CALLERS.map((c) => c.id); },
    /** debug: take a call from the trial character straight away */
    trialCall() { converse('trial', testCall('trial')); },
    /** a different save: forget calls that belonged to the old one */
    forget() { tests = []; },
  };
}
