/**
 * The Sponsors window: the deals the team has, the offers on the table, extensions, leaving a deal, the last race's payments and the lender.
 * The rules are in world/sponsors.ts and world/finance.ts; this only shows them and passes on what the player chooses.
 */
import { CATALOGUE, LEAGUE_NAMES, money } from '../core/parts.ts';
import { BOND_NAMES, COMPANIES, coverOf, poolOf, LOAN_LIMIT, LOAN_SHARE, PARTNER_PERKS, PERKS, RIVALRIES, TARGETS, asksFor, blocker, bondLevel, easier, exitFeeOf, feeOf, fitOf, imageOf, isMaker, minorSlots, prizeFor, type Ask, type CompanyId, type Contract, type Offer, type Style } from '../world/sponsors.ts';
import { REPS, TEMPERS } from '../world/reps.ts';
import { drawLogo } from '../art/logos.ts';
import { carries, ensureAssets, seasonLeft, ensureEcon, exitPayer, extendDeal, finalTerm, haggle, leaveDeal, levelOf, offers, partsAtRisk, payOffLoan, running, signDeal } from '../world/finance.ts';
import type { SaveGame } from '../core/types.ts';

export interface SponsorDeps {
  save(): SaveGame;
  /** something was signed, left or paid: refresh the game */
  changed(said?: string): void;
  /** things that happened to the deals since the window was last read */
  news(): string[];
  seen(): void;
  /** a picture of a company's representative */
  face(id: CompanyId): HTMLCanvasElement | null;
}
const STYLE: Record<Style, string> = { safe: 'Safe: big fee, little on top', mixed: 'Balanced', results: 'Results: small fee, big win money' };

export function createSponsors(d: SponsorDeps) {
  const wrap = document.createElement('div'); wrap.id = 'spwin'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Sponsors');
  const box = document.createElement('div'); box.className = 'fw panel'; wrap.append(box); document.body.append(wrap);
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const kpi = (label: string, value: string, sub = '', cls = '') => { const k = mk('div', `kpi ${cls}`); k.append(mk('span', 'kl', label), mk('b', 'kv', value), mk('span', 'ks', sub)); return k; };
  /** a button that has to be pressed twice; the first press says what will happen */
  let armed: string | null = null;
  function twice(key: string, label: string, confirm: string, act: () => void, cls = '') {
    const b = mk('button', cls, armed === key ? confirm : label); if (armed === key) b.classList.add('armed');
    b.onclick = () => { if (armed !== key) { armed = key; render(); return; } armed = null; act(); };
    return b;
  }
  /** the representative, with anything they have to say */
  function person(id: CompanyId, says?: string) {
    const r = REPS[id], box = mk('div', 'rep'), pic = d.face(id), who = mk('div', 'who');
    who.append(mk('b', '', r.name), mk('span', '', TEMPERS[r.temper])); if (pic) box.append(pic); box.append(who);
    if (says) box.append(mk('q', '', says));
    return box;
  }
  const ASKS: Record<Ask, string> = { fee: 'More per race', results: 'More for results', target: 'Easier target', cover: 'More damage cover' };
  /** the company whose counter-offer choices are showing, and what was last said by someone who walked out */
  let asking: string | null = null, parting: string | null = null;
  const reward = (id: CompanyId, lv: number) => {
    const c = COMPANIES[id], part = Object.values(CATALOGUE).find((p) => p.partner && p.maker === id);
    return `${lv === 3 ? 'Partner' : 'At Partner'}: ${part ? `their own ${part.name}, ` : ''}their paint scheme, and ${PARTNER_PERKS[c.perk].toLowerCase()}.`;
  };
  const e0 = () => ensureEcon(d.save());
  const coverNow = (o: Offer) => coverOf(o, levelOf(d.save()), bondLevel(e0().bond[o.company] ?? 0) === 3, seasonLeft(d.save()));
  const terms = (o: Offer) => {
    const dl = mk('dl', 'terms');
    const row = (k: string, v: string) => dl.append(mk('dt', '', k), mk('dd', '', v));
    row('Every race', money(feeOf(ensureEcon(d.save()), o))); row('Win', `+${money(o.win)}`); if (o.podium) row('Podium', `+${money(o.podium)}`); row('Target', `${TARGETS[o.target]}: +${money(o.bonus)}`);
    if (o.perk === 'cover' || o.perk === 'pool') {
      const w = coverNow(o), signed = e0().contracts.find((c) => c.company === o.company);
      if (!signed) row('Damage cover', `Your pick when you sign: up to ${money(w.race)} every race, or one pool of ${money(w.pool)} for the rest of the season`);
    } else if (o.perk && o.perk !== 'parts') row('Also', PERKS[o.perk]);
    if (o.supply) row('Supplies', `${o.supply.qty} x ${CATALOGUE[o.supply.part].name}. It must be on the car or they do not pay.`);
    if (isMaker(o.company)) {
      const special = Object.values(CATALOGUE).find((p) => p.sponsor && !p.partner && p.maker === o.company);
      row('Their parts', `${o.role === 'major' ? '25%' : '15%'} off${special ? `. Sponsored teams only: ${special.name}, from ${LEAGUE_NAMES[special.lvl]}` : ''}`);
    }
    return dl;
  };
  const head = (o: Offer) => {
    const c = COMPANIES[o.company], h = mk('div', 'ch'); h.append(mk('b', '', c.name), mk('em', '', STYLE[o.style]));
    const logo = mk('canvas', 'splogo'); logo.width = 420; logo.height = 130; logo.setAttribute('aria-hidden', 'true'); drawLogo(logo.getContext('2d')!, o.company, 210, 65, 420, 130);
    return [logo, h, mk('p', 'dim', c.about)];
  };

  function signed(c: Contract): HTMLElement {
    const save = d.save(), e = ensureEcon(save), a = ensureAssets(save), b = save.career.team.entries[0].build, card = mk('section', 'fcard deal');
    const bond = e.bond[c.company] ?? 0, lv = bondLevel(bond);
    card.append(mk('h3', '', c.role === 'major' ? 'Major sponsor' : 'Minor sponsor'), ...head(c), person(c.company, lv === 3 ? REPS[c.company].partner : undefined), terms(c));
    const bar = mk('span', 'bar'), fill = mk('i'); fill.style.width = `${bond}%`; bar.append(fill);
    card.append(mk('p', 'dim', `Partnership: ${BOND_NAMES[lv - 1]}${isMaker(c.company) ? (lv >= 2 ? '. Their parts open to you a league early.' : '. At Trusted their parts open a league early.') : ''}`), bar, mk('p', lv === 3 ? 'up' : 'dim', reward(c.company, lv)));
    const form = c.perk ?? (lv === 3 ? COMPANIES[c.company].perk : undefined);
    if (form === 'cover') card.append(mk('p', 'up', `Damage cover: up to ${money(coverOf(c, levelOf(save), lv === 3).race)} of repairs every race.`));
    if (form === 'pool') { const p = poolOf(e, c, levelOf(save)); card.append(mk('p', p.left ? 'up' : 'warn', `Damage cover: ${money(p.left)} of a ${money(p.size)} season pool left.`)); }
    if (c.run) card.append(mk('p', 'dim', `Target met in ${c.met} of ${c.run} race${c.run > 1 ? 's' : ''}.`));
    if (c.supply && !carries(b, c.supply.part, c.supply.qty)) card.append(mk('p', 'warn', `Not paying: their ${CATALOGUE[c.supply.part].name} is not on the car.`));
    if (c.extended) card.append(mk('p', 'up', 'Extended: the deal carries on next season.'));
    else if (c.extend) {
      const x = mk('div', 'ext'); x.append(mk('p', 'up', `They offer to extend for next season: ${money(c.extend.fee)} a race, ${money(c.extend.win)} a win.`));
      const btn = mk('button', 'primary', 'Accept extension'); btn.onclick = () => { if (extendDeal(save, c.company)) d.changed(`${COMPANIES[c.company].name} are staying on.`); render(); }; x.append(btn); card.append(x);
    } else if (finalTerm(save)) card.append(mk('p', 'warn', 'Ends after this season.'));
    const lose = partsAtRisk(save, [c.company]), payer = exitPayer(save, c), cant = !payer, fee = payer === 'lender' ? `the lender adds ${money(c.exitFee)} and interest to your loan` : `pay ${money(c.exitFee)}`;
    const leave = twice(`leave:${c.company}`, `Leave (exit fee ${money(c.exitFee)})`, `Really leave? You ${payer === 'lender' ? 'will owe more: ' : ''}${fee}${lose.length ? `, and lose ${lose.join(', ')}` : ''}. Press again`, () => { const r = leaveDeal(save, c.company); if (r.ok) d.changed(`We have left ${COMPANIES[c.company].name}.${r.off.length ? ` Off the car: ${r.off.join(', ')}.` : ''}`); render(); });
    leave.disabled = cant; card.append(leave);
    if (lose.length) card.append(mk('p', 'dim', `Leaving or ending this deal takes off: ${lose.join(', ')}.`));
    if (cant) card.append(mk('p', 'dim', 'Not enough cash for the exit fee.'));
    else if (payer === 'lender') card.append(mk('p', 'dim', 'You cannot pay the exit fee, so the lender would add it to your loan.'));
    return card;
  }
  function offered(o: Offer): HTMLElement {
    const save = d.save(), e = ensureEcon(save), why = blocker(e, o, levelOf(save)), card = mk('section', 'fcard deal offer');
    const r = REPS[o.company], fit = fitOf(e, o.company), key = `${o.company}:${o.role}`;
    card.append(...head(o), person(o.company, o.talk && o.talk !== 'walk' ? r[o.talk] : r.pitch), terms(o));
    if (fit) card.append(mk('p', fit > 0 ? 'up' : 'warn', fit > 0 ? 'They like how you drive, and it shows in the money.' : o.style === 'safe' ? 'They are wary of how you drive.' : 'They are wary of how you drive, so they offer less.'));
    const rivals = RIVALRIES.filter((r) => r.includes(o.company)).map(([x, y]) => COMPANIES[x === o.company ? y : x].name);
    if (rivals.length) card.append(mk('p', 'dim', `Will not share a car with ${rivals.join(' or ')}.`));
    card.append(mk('p', 'dim', `Runs to the end of the season. Leaving early costs ${money(exitFeeOf(o))}.`));
    if (why) card.append(mk('p', 'warn', why));
    else {
      const deal = (key: string, label: string, how: Offer) => card.append(twice(key, label, `Sign with ${COMPANIES[o.company].name}?${o.supply ? ' Their part goes on the car.' : ''} Press again`, () => { if (signDeal(save, how)) d.changed(`${COMPANIES[o.company].name} signed.`); render(); }, 'primary'));
      if (o.perk === 'cover') {
        const w = coverNow(o);
        deal(`sign:${o.company}:${o.role}`, `Sign: ${money(w.race)} every race`, o);
        deal(`pool:${o.company}:${o.role}`, `Sign: ${money(w.pool)} season pool`, { ...o, perk: 'pool' });
      } else deal(`sign:${o.company}:${o.role}`, 'Sign', o);
    }
    if (o.talk) card.append(mk('p', 'dim', { yes: 'They agreed to your counter-offer.', half: 'They met you halfway.', held: 'They would not move.', walk: '' }[o.talk]));
    else if (!why && asking !== key) { const b = mk('button', '', 'Make a counter-offer'); b.onclick = () => { asking = key; render(); }; card.append(b); }
    else if (!why) {
      const row = mk('div', 'asks'), safe = o.style === 'safe' || r.temper === 'easy';
      for (const a of asksFor(o)) {
        const b = mk('button', '', a === 'target' ? `${ASKS[a]}: ${TARGETS[easier(o.target)!].toLowerCase()}` : ASKS[a]);
        b.onclick = () => { asking = null; if (haggle(save, o, a) === 'walk') parting = `${r.name}, ${COMPANIES[o.company].name}: \u201c${r.walk}\u201d Their offer is gone until next quarter.`; d.changed(); render(); }; row.append(b);
      }
      card.append(mk('p', 'dim', `One try. They may agree, meet you halfway, or ${safe ? 'stick to what they offered' : 'walk away'}.`), row);
    }
    return card;
  }
  const empty = (title: string) => { const c = mk('section', 'fcard deal empty'); c.append(mk('h3', '', title), mk('p', 'dim', 'Empty. Choose from the offers below.')); return c; };

  function render() {
    const save = d.save(), e = ensureEcon(save), lvl = levelOf(save), top = box.querySelector('.fbody')?.scrollTop ?? 0; box.textContent = '';
    const hd = mk('div', 'fh'); hd.append(mk('h2', '', 'Sponsors')); const x = mk('button', '', 'Close'); x.id = 'sp-x'; x.onclick = close; hd.append(x); box.append(hd);
    const body = mk('div', 'fbody'); box.append(body);
    for (const n of d.news()) body.append(mk('p', 'news', n));
    if (parting) body.append(mk('p', 'news', parting));
    const b = save.career.team.entries[0].build, fees = e.contracts.reduce((s, c) => s + (c.supply && !carries(b, c.supply.part, c.supply.qty) ? 0 : feeOf(e, c)), 0), floor = prizeFor(20, lvl), sure = fees + floor, cost = running(save);
    const k = mk('div', 'kpis');
    const pull = e.appeal < 25 ? 'Little known' : e.appeal < 45 ? 'Modest' : e.appeal < 65 ? 'Well regarded' : 'Sought after';
    const known = { clean: ['A clean driver', 'tidy firms like it; showy brands are less keen'], rough: ['A hard racer', 'showy brands like it; tidy firms are wary'], open: ['Not yet typecast', 'how you race will decide who warms to you'] }[imageOf(e)];
    k.append(kpi('Sure income per race', money(sure), `fees plus ${money(floor)} for finishing, before any bonus`, sure < cost ? 'neg' : ''), kpi('Running cost per race', money(cost), 'repairs and new parts are extra'), kpi('Team appeal', pull, 'good results bring richer offers'), kpi('Known as', known[0], known[1]));
    body.append(k);
    if (e.loan) {
      const l = mk('section', 'fcard loan'); l.append(mk('h3', '', 'Emergency loan'), mk('p', '', `Owed ${money(e.loan.owed)}. ${Math.round(LOAN_SHARE * 100)}% of everything you earn goes to the lender, and full servicing is not allowed until it is paid.`),
        mk('p', 'warn', e.loan.taken >= LOAN_LIMIT ? 'The lender will not help again. Run out of money once more and the team folds.' : `Bail-out ${e.loan.taken} of ${LOAN_LIMIT}.`),
        mk('p', 'dim', 'To get out: swap deals that pay for results for safe ones (the lender will add an exit fee you cannot pay to the loan), fill every slot, and race a cheaper car until it is paid off.'));
      const pay = mk('button', '', `Pay it off now (${money(e.loan.owed)})`); pay.disabled = ensureAssets(save).cash < e.loan.owed; pay.onclick = () => { if (payOffLoan(save)) d.changed('The loan is paid off.'); render(); }; l.append(pay); body.append(l);
    }
    const slots = mk('div', 'deals'), major = e.contracts.find((c) => c.role === 'major'), minors = e.contracts.filter((c) => c.role === 'minor'), n = minorSlots(lvl);
    slots.append(major ? signed(major) : empty('Major sponsor'));
    for (let i = 0; i < n; i++) slots.append(minors[i] ? signed(minors[i]) : empty('Minor sponsor'));
    body.append(mk('h3', 'sect', `Your deals${n < 4 ? ` (${n} minor slots in this league; more higher up)` : ''}`), slots);
    const all = offers(save).filter((o) => !e.contracts.some((c) => c.company === o.company));
    for (const [role, title] of [['major', 'Offers: major sponsor'], ['minor', 'Offers: minor sponsors']] as const) {
      const list = mk('div', 'deals'); for (const o of all.filter((q) => q.role === role)) list.append(offered(o));
      const det = mk('details', 'offers'), full = role === 'major' ? !!major : minors.length >= n; det.open = !full; det.append(mk('summary', 'sect', `${title}${full ? ' (slot filled)' : ''}`), list); body.append(det);
    }
    body.append(mk('p', 'dim', 'New offers arrive each quarter.'));
    if (e.last) {
      const r = mk('section', 'fcard'); r.append(mk('h3', '', 'Last race payments'));
      for (const l of e.last.lines) { const row = mk('div', 'payline'); row.append(mk('span', '', l.label), mk('b', l.amount < 0 ? 'dn' : 'up', money(l.amount))); r.append(row); }
      if (!e.last.lines.length) r.append(mk('p', 'dim', 'Nothing came in.'));
      for (const t of e.last.notes) r.append(mk('p', 'dim', t)); body.append(r);
    }
    body.scrollTop = top;
  }
  /** something wants the player's attention: a free slot with a deal to fill it, an extension waiting, or a debt */
  function attention(): boolean {
    const save = d.save(), e = ensureEcon(save); if (!save.world) return false;
    return !!e.loan || e.contracts.some((c) => c.extend && !c.extended) || offers(save).some((o) => !blocker(e, o, levelOf(save)));
  }
  function open() { armed = null; asking = null; parting = null; render(); wrap.hidden = false; (box.querySelector('#sp-x') as HTMLElement | null)?.focus(); }
  function close() { if (!wrap.hidden) d.seen(); wrap.hidden = true; }
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  return { open, close, render, attention, isOpen: () => !wrap.hidden };
}
