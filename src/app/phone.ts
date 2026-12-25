/**
 * The phone: a call from the rival ringing, the conversation, and ringing them yourself. One conversation between races.
 * Every reply shows its tone, and saying nothing (hanging up, or letting it ring) is always a choice with its own consequences.
 */
import * as C from '../world/calls.ts';
import { standing, bondOf } from '../world/people.ts';
import type { SaveGame } from '../core/types.ts';

export interface PhoneDeps { save(): SaveGame; changed(): void; face(mood: 'angry' | 'calm'): HTMLCanvasElement | null; opened(): void; closed(): void }

export function createPhone(d: PhoneDeps) {
  const wrap = document.createElement('div'); wrap.id = 'phone'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Phone');
  wrap.innerHTML = '<div class="panel ph"><div class="ph-who"><span class="ph-face"></span><div><b></b><small></small></div></div><p class="ph-line" aria-live="polite"></p><div class="ph-replies"></div></div>';
  document.body.append(wrap);
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => wrap.querySelector(q) as T;
  const who = () => { const w = d.save().world; return w?.rivalId ? w.drivers[w.rivalId] : null; };
  const isOpen = () => !wrap.hidden;
  function close() { if (!isOpen()) return; wrap.hidden = true; (document.activeElement as HTMLElement | null)?.blur(); d.closed(); }
  /** one screen of the phone: what is said, and what can be done about it */
  function screen(status: string, line: string, actions: [string, string, () => void, string?][], mood: 'angry' | 'calm' = 'calm') {
    $('.ph-who b').textContent = who()?.name ?? ''; $('.ph-who small').textContent = status;
    const face = $('.ph-face'), pic = d.face(mood); face.replaceChildren(...(pic ? [pic] : []));
    const p = $('.ph-line'); p.textContent = line; p.hidden = !line;
    const list = $('.ph-replies'); list.replaceChildren();
    for (const [tone, text, act, cls] of actions) {
      const b = document.createElement('button'); b.className = cls ?? '';
      if (tone) { const i = document.createElement('i'); i.textContent = tone; b.append(i); }
      b.append(text); b.onclick = act; list.append(b);
    }
    if (!isOpen()) { wrap.hidden = false; d.opened(); }
    list.querySelector('button')?.focus();
  }
  const mood = () => (bondOf(d.save().world!, d.save().world!.rivalId!).feel.resentment >= 55 ? 'angry' as const : 'calm' as const);
  const done = (status: string, line: string) => screen(status, line, [['', 'Put the phone away', close, 'primary']], mood());

  function ringing() {
    screen('is calling…', '', [
      ['', 'Answer', talk, 'primary'],
      ['', 'Let it ring', () => { C.decline(d.save().world!); d.changed(); close(); }],
    ], mood());
  }
  function talk() {
    const call = C.incoming(d.save().world!); if (!call) return close();
    const say = (n: number) => { const back = C.answer(d.save().world!, n); d.changed(); done(n < 0 ? 'You hung up.' : 'on the line', back ? `“${back}”` : ''); };
    screen('on the line', `“${call.open}”`, [...call.replies.map((r, n): [string, string, () => void] => [r.tone, r.text, () => say(n)]), ['Silent', 'Hang up without a word', () => say(-1), 'quiet']], mood());
  }
  function contact() {
    const w = d.save().world!, b = bondOf(w, w.rivalId!), spoken = C.talkedThisGap(w), ways = C.openers(w);
    const line = spoken ? 'You have already spoken since the last race.' : !ways.length ? 'There is nothing new to say just now.' : standing(b)[0];
    screen('Your childhood rival', line, [
      ...(spoken || !ways.length ? [] : [['', 'Call', dial, 'primary'] as [string, string, () => void, string]]),
      ['', 'Close', close],
    ], mood());
  }
  function dial() {
    screen('What do you open with?', '', [
      ...C.openers(d.save().world!).map((o): [string, string, () => void] => [o.tone, o.text, () => { const back = C.ask(d.save().world!, o.id); d.changed(); done('on the line', `“${back}”`); }]),
      ['', 'Never mind', close, 'quiet'],
    ], mood());
  }
  /** opens on whatever is waiting: their call, or their number */
  function open() { const w = d.save().world; if (!w?.rivalId) return; if (C.incoming(w)) ringing(); else contact(); }
  // while the phone is up nothing else hears the keyboard; Escape only closes it when nobody is waiting for an answer
  addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); close(); }
  }, true);
  return { open, close, isOpen, waiting: () => { const w = d.save().world; return !!(w?.rivalId && C.incoming(w)); } };
}
