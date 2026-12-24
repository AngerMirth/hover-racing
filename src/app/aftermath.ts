/** The post-race overlay: a card with the result, the car and the money, and each person's words over their head in turn. Nothing to do but watch. */
import { reactions, type AfterFacts, type Speaker } from '../world/aftermath.ts';
import { money } from '../core/parts.ts';

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
/** seconds a line stays up before the next: long enough to read */
export const lineTime = (text: string) => Math.max(3.5, 1.6 + text.length * 0.055);

export function createAfterPanel(host: HTMLElement, done: () => void) {
  const root = document.createElement('div'); root.id = 'after'; root.hidden = true;
  root.innerHTML = '<div class="after-card panel"><h2></h2><p class="after-sub"></p><dl></dl><button class="primary">Back to HQ</button></div><div class="after-say" role="status" aria-live="polite" hidden><small></small><span></span></div><button class="after-next" aria-label="Next line"></button>';
  host.append(root);
  const $ = <T extends Element>(q: string) => root.querySelector(q) as unknown as T;
  const card = $<HTMLElement>('.after-card'), bubble = $<HTMLElement>('.after-say'), next = $<HTMLButtonElement>('.after-next');
  let lines: ReturnType<typeof reactions> = [], at = -1, left = 0, names: Record<Speaker, string> = { owner: '', mechanic: '', rival: '' };
  const show = (i: number) => {
    at = i; const l = lines[i]; bubble.hidden = !l; next.hidden = i >= lines.length - 1; if (!l) return;
    $('.after-say small').textContent = names[l.who]; $('.after-say span').textContent = l.text; left = lineTime(l.text);
  };
  $<HTMLButtonElement>('.after-card button').onclick = () => done();
  next.onclick = () => { if (at < lines.length - 1) show(at + 1); next.blur(); };
  const row = (label: string, value: string, cls = '') => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = value; dd.className = cls; $('dl').append(dt, dd); };
  return {
    open(f: AfterFacts, who: Record<Speaker, string>) {
      lines = reactions(f); names = who; root.hidden = false; at = -1; left = 1.1; bubble.hidden = true; next.hidden = lines.length < 2; $('dl').textContent = '';
      $('h2').textContent = f.place === null ? 'Did not finish' : f.place === 1 ? 'Winner!' : `${ord(f.place)} of ${f.of}`;
      $('.after-sub').textContent = `${f.round}  ·  ${f.circuit}`;
      row('Started', ord(f.start));
      row('Car', f.damage.length ? f.damage.join(', ') : 'No damage');
      if (f.covered) row('Damage cover', `${money(f.covered)} of repairs paid by your sponsors`);
      if (f.repairs) row('Repairs', `${money(f.repairs)}, on the quarterly bill`);
      for (const m of f.money) row(m.label, `${m.amount < 0 ? '−' : '+'}${money(Math.abs(m.amount))}`, m.amount < 0 ? 'neg' : '');
      if (f.money.length) row('Earned', money(f.total), 'sum');
      row('Championship', `${ord(f.champ.pos)} of ${f.champ.of}  ·  ${f.champ.points} pts${f.champ.gained ? ` (+${f.champ.gained})` : ''}`);
      for (const n of f.notes) row('Note', n);
      if (f.seasonOver) row('Season', 'That was the last round.');
    },
    close() { root.hidden = true; lines = []; },
    active: () => !root.hidden,
    /** how much of the picture the card covers on the right, px */
    width: () => (root.hidden || root.clientWidth < 700 ? 0 : card.offsetWidth),
    /** `head` gives a speaker's place in the picture, in percent */
    update(dt: number, head: (who: Speaker) => { x: number; y: number } | null) {
      if (root.hidden) return;
      left -= dt; if (left <= 0 && at < lines.length - 1) show(at + 1);
      const l = lines[at], p = l && head(l.who);
      if (!p) return;
      // over the speaker, but never under the card or off the picture; the tail still points at them
      const w = root.clientWidth, half = bubble.offsetWidth / 2, at_ = (p.x / 100) * w, hi = (root.clientWidth < 700 ? w : card.offsetLeft) - half - 8, x = Math.max(half + 8, Math.min(hi, at_));
      bubble.style.left = `${x}px`; bubble.style.top = `${Math.max(20, p.y)}%`; bubble.style.setProperty('--tail', `${Math.max(14, Math.min(half * 2 - 14, half + at_ - x))}px`);
    },
  };
}
