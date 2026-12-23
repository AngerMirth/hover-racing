import type { CarBuild } from '../core/types.ts';
import { CATALOGUE, money, required, runningBreakdown, runningPerRace, type Assets, type Cuts, type LedgerKind } from '../core/parts.ts';

/**
 * The Finances window: a big (about 70% of the screen) overlay with the team's cash, what it costs to run the car, the next quarterly bill, a balance history, the full money log,
 * spending by category and what stock the team holds. It only reads the assets; the caller decides when to open it and re-render it. Deals are handled in the Sponsors window.
 */
export interface FinDeps {
  assets(): Assets; build(): CarBuild;
  bill(): { name: string; done: number; total: number; estimate: number; repairs: number } | null;
  /** running costs sponsors cover */
  cuts(): Cuts | undefined;
  income(): { fees: number; deals: number; owed: number };
  openSponsors(): void;
}
const KIND: Record<LedgerKind | 'other', string> = { parts: 'Parts', running: 'Running costs', repair: 'Repairs', prize: 'Prize money', sponsor: 'Sponsors', loan: 'Loan', test: 'Testing credit', other: 'Other' };

export function createFinance(d: FinDeps) {
  const wrap = document.createElement('div'); wrap.id = 'finwin'; wrap.hidden = true; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Finances');
  const box = document.createElement('div'); box.className = 'fw panel'; wrap.append(box); document.body.append(wrap);
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const card = (title: string, cls = '') => { const c = mk('section', `fcard ${cls}`); c.append(mk('h3', '', title)); return c; };
  const kpi = (label: string, value: string, sub = '', cls = '') => { const k = mk('div', `kpi ${cls}`); k.append(mk('span', 'kl', label), mk('b', 'kv', value), mk('span', 'ks', sub)); return k; };
  const bars = (rows: { label: string; amount: number; note?: string; cls?: string }[]) => {
    const max = Math.max(1, ...rows.map((r) => Math.abs(r.amount))), out = mk('div', 'hbars');
    for (const r of rows) { const row = mk('div', 'hb'), bar = mk('span', 'bar'), f = mk('i', r.cls ?? ''); f.style.width = `${(Math.abs(r.amount) / max) * 100}%`; bar.append(f); const nm = mk('span', 'nm', r.label); if (r.note) nm.append(mk('small', '', r.note)); row.append(nm, bar, mk('b', '', money(r.amount))); out.append(row); }
    return out;
  };

  function chart(a: Assets): SVGSVGElement | HTMLElement {
    if (!a.ledger.length) return mk('p', 'dim', 'No transactions yet. The balance history appears here once money moves.');
    let bal = a.cash - a.ledger.reduce((s, l) => s + l.amount, 0); const pts = [bal]; for (const l of a.ledger) { bal += l.amount; pts.push(bal); }
    const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), W = 600, H = 150, pad = 6, span = Math.max(1, hi - lo);
    const X = (i: number) => (i / Math.max(1, pts.length - 1)) * W, Y = (v: number) => pad + (1 - (v - lo) / span) * (H - 2 * pad);
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Balance after each transaction');
    const line = (cls: string, dd: string) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', dd); p.setAttribute('class', cls); svg.append(p); };
    line('zero', `M0 ${Y(0)} H${W}`);
    const d = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');
    line('area', `${d} L${W} ${Y(0)} L0 ${Y(0)} Z`); line('ln', d);
    return svg;
  }

  function render() {
    const a = d.assets(), b = d.build(), per = runningPerRace(b, d.cuts()), bill = d.bill(); box.textContent = '';
    const head = mk('div', 'fh'); head.append(mk('h2', '', 'Finances')); const x = mk('button', '', 'Close'); x.id = 'fin-x'; x.onclick = close; head.append(x); box.append(head);
    const body = mk('div', 'fbody'); box.append(body);
    const k = mk('div', 'kpis');
    k.append(kpi('Cash', money(a.cash), a.cash < 0 ? 'In the red' : 'In the bank', a.cash < 0 ? 'neg' : ''),
      kpi('Running cost', money(per), 'per race, at the current spec'),
      kpi('Next quarterly bill', bill ? money(bill.estimate) : 'None due', bill ? `${bill.name}: ${bill.done} of ${bill.total} races done${bill.repairs ? `, incl. ${money(bill.repairs)} repairs so far` : ''}` : 'No season in progress'),
      kpi('Cash covers', per ? `${Math.max(0, Math.floor(a.cash / per))} races` : '–', 'of running costs, nothing else'));
    body.append(k);
    const cols = mk('div', 'fcols'), L = mk('div', 'fcol'), R = mk('div', 'fcol'); cols.append(L, R); body.append(cols);

    const hist = card('Balance history'); hist.append(chart(a)); L.append(hist);
    const log = card('Money log', 'grow'), tbl = mk('div', 'ltable');
    const hd = mk('div', 'lrow lhead'); hd.append(mk('span', '', 'Day'), mk('span', '', 'Item'), mk('span', '', 'Type'), mk('span', 'amt', 'Amount')); tbl.append(hd);
    for (const l of [...a.ledger].reverse()) { const r = mk('div', 'lrow'); r.append(mk('span', '', String(l.day)), mk('span', 'it', l.text), mk('span', 'ty', KIND[l.kind ?? 'other']), mk('span', `amt ${l.amount < 0 ? 'dn' : 'up'}`, `${l.amount < 0 ? '' : '+'}${money(l.amount)}`)); tbl.append(r); }
    if (!a.ledger.length) tbl.append(mk('p', 'dim', 'Nothing yet.'));
    log.append(tbl); L.append(log);

    const rc = card('What a race costs to run'); rc.append(bars(runningBreakdown(b, d.cuts()).map((r) => ({ label: r.label, amount: r.amount, note: r.note })))); rc.append(mk('p', 'dim', 'Billed every quarter once the term’s races are done, including races you forfeit.')); R.append(rc);
    const cat = new Map<string, number>(); for (const l of a.ledger) cat.set(KIND[l.kind ?? 'other'], (cat.get(KIND[l.kind ?? 'other']) ?? 0) + l.amount);
    const sp = card('Money in and out (log)'); sp.append(cat.size ? bars([...cat].map(([label, amount]) => ({ label, amount, cls: amount < 0 ? 'dn' : 'up' }))) : mk('p', 'dim', 'Nothing yet.')); R.append(sp);
    const need = required(b); let onCar = 0, spare = 0; const spares: { name: string; qty: number; value: number }[] = [];
    for (const [id, n] of Object.entries(a.owned)) { const p = CATALOGUE[id]; if (!p) continue; const fit = Math.min(n, need[id] ?? 0), extra = n - fit; onCar += fit * p.price; spare += extra * p.price; if (extra) spares.push({ name: p.name, qty: extra, value: extra * p.price }); }
    const as = card('Stock'); as.append(bars([{ label: 'Fitted to the car', amount: onCar }, { label: 'Spares in the store', amount: spare, cls: 'sp' }]));
    spares.sort((q, w) => w.value - q.value); if (spares.length) { const ul = mk('ul', 'spares'); for (const s of spares.slice(0, 6)) ul.append(mk('li', '', `${s.qty} x ${s.name} (${money(s.value)})`)); as.append(ul); } else as.append(mk('p', 'dim', 'No spares.'));
    R.append(as);
    const got = d.income(), inc = card('Income'); inc.append(mk('p', 'dim', got.deals ? `${got.deals} sponsor deal${got.deals > 1 ? 's' : ''}: ${money(got.fees)} a race in fees, plus bonuses and series prize money.` : 'No sponsors signed. Series prize money alone will not cover the running costs.'));
    if (got.owed) inc.append(mk('p', 'dim', `Owed to the lender: ${money(got.owed)}.`));
    const sb = mk('button', '', 'Open sponsors'); sb.onclick = () => { close(); d.openSponsors(); }; inc.append(sb); R.prepend(inc);
  }
  function open() { render(); wrap.hidden = false; (box.querySelector('#fin-x') as HTMLElement | null)?.focus(); }
  function close() { wrap.hidden = true; }
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  return { open, close, render, isOpen: () => !wrap.hidden, toggle: () => (wrap.hidden ? open() : close()) };
}
