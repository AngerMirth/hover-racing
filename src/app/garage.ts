import type { CarBuild } from '../core/types.ts';
import { CHASSIS, CONTROLS, ENGINES, LIVERIES, MOUNTS, PRESETS, clone } from '../core/build.ts';
import type { createCompare } from './compare.ts';
import { CATALOGUE, gradesOf, money, type Grade, type EmitterGrade, type Part, type Slot } from '../core/parts.ts';

/**
 * The workshop's parts bench: the same choices the old car look test offered, as a tabbed garage panel (cars, body, power, aero, paint).
 * It only edits the build it is given; the caller saves, rebuilds the 3D car and lets the mechanic comment.
 */
export interface GarageHooks {
  build(): CarBuild;
  replace(b: CarBuild, label: string, id: string): void;
  changed(label: string, kind: ChangeKind, value: string): void;
  /** what the current build still needs buying, and whether the team can afford it */
  plan(): { lines: { text: string; cost: number }[]; cost: number; cash: number; ready: boolean; running: number };
  buy(): void;
  /** the part comparison card (shared with the parts store) */
  cmp: ReturnType<typeof createCompare>;
}
export type ChangeKind = 'preset' | 'chassis' | 'mount' | 'engine' | 'emitters' | 'control' | 'finish' | 'livery' | 'aero';
type Kind = ChangeKind;
interface Field { id: string; label: string; kind: Kind; opts: [string, string][]; get(b: CarBuild): string; set(b: CarBuild, v: string): void }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export function buildGarage(root: HTMLElement, h: GarageHooks) {
  /** the comparison for trying one change on the car as it is now (null when it would change nothing) */
  const cmpFor = (title: string, mut: (c: CarBuild) => void, note = '') => { const cur = h.build(), cand = clone(cur); mut(cand); return { title, note, cur, cand: JSON.stringify(cand) === JSON.stringify(cur) ? null : cand }; };
  const CMP_KINDS = new Set<string>(['chassis', 'engine', 'control', 'emitters']);
  const engineOpts = Object.entries(ENGINES).map(([k, v]) => [k, v.name] as [string, string]);
  const FIELDS: Record<'body' | 'power', Field[]> = {
    body: [
      { id: 'finish', label: 'Finish', kind: 'finish', opts: [['feeder', 'Feeder league'], ['league1', 'League One']], get: (b) => b.finish, set: (b, v) => (b.finish = v as CarBuild['finish']) },
      { id: 'chassis', label: 'Chassis', kind: 'chassis', opts: Object.entries(CHASSIS), get: (b) => b.chassis, set: (b, v) => (b.chassis = v as CarBuild['chassis']) },
      { id: 'mount', label: 'Engine mount', kind: 'mount', opts: Object.entries(MOUNTS), get: (b) => b.mount, set: (b, v) => (b.mount = v as CarBuild['mount']) },
      { id: 'ctrl', label: 'Control surfaces', kind: 'control', opts: Object.entries(CONTROLS), get: (b) => b.control, set: (b, v) => (b.control = v as CarBuild['control']) },
    ],
    power: [
      // In the car's own frame +x is its left, so engine 0 is the left engine in side-by-side mounts.
      { id: 'eng0', label: 'Left engine', kind: 'engine', opts: engineOpts, get: (b) => b.engines[0], set: (b, v) => (b.engines[0] = v as CarBuild['engines'][0]) },
      { id: 'eng1', label: 'Right engine', kind: 'engine', opts: engineOpts, get: (b) => b.engines[1], set: (b, v) => (b.engines[1] = v as CarBuild['engines'][1]) },
      { id: 'emit', label: 'Emitters', kind: 'emitters', opts: [4, 5, 6, 7, 8].map((n) => [String(n), `${n} emitters`]), get: (b) => String(b.emitters), set: (b, v) => (b.emitters = Number(v) as CarBuild['emitters']) },
    ],
  };
  const AERO = [['frontWing', 'Front wing'], ['canards', 'Canards'], ['fenders', 'Fenders'], ['rearWing', 'Rear wing'], ['winglets', 'Winglets'], ['diffuser', 'Diffuser']] as const;
  const TABS = [['cars', 'Cars'], ['body', 'Body'], ['power', 'Power'], ['aero', 'Aero'], ['paint', 'Paint']] as const;

  root.textContent = '';
  const tabs = el('div', 'tabs'), panes = el('div', 'panes'); tabs.setAttribute('role', 'tablist');
  const paneOf: Record<string, HTMLElement> = {}, tabOf: Record<string, HTMLButtonElement> = {}, syncs: (() => void)[] = [];
  for (const [id, name] of TABS) {
    const t = el('button', '', name); t.setAttribute('role', 'tab'); tabOf[id] = t; tabs.append(t);
    const p = el('div', 'pane'); paneOf[id] = p; panes.append(p);
    t.onclick = () => select(id);
  }
  function select(id: string) { for (const [k] of TABS) { paneOf[k].hidden = k !== id; tabOf[k].setAttribute('aria-selected', String(k === id)); } }

  // ---- cars (example builds)
  const cards = el('div', 'cards'); paneOf.cars.append(el('p', 'hint', 'Start from an example car, then change anything.'), cards);
  for (const p of PRESETS) {
    const b = el('button', 'card'), n = el('b', '', p.name), s = el('span', '', p.note); b.dataset.id = p.id; b.append(n, s);
    b.onclick = () => h.replace(clone(p.build), p.name, p.id); cards.append(b);
  }
  syncs.push(() => cards.querySelectorAll<HTMLButtonElement>('button').forEach((x) => x.setAttribute('aria-pressed', String(JSON.stringify(PRESETS.find((p) => p.id === x.dataset.id)!.build) === JSON.stringify(h.build())))));

  // ---- option rows
  for (const tab of ['body', 'power'] as const) for (const f of FIELDS[tab]) {
    const row = el('div', 'field'), lab = el('span', 'lab', f.label), chips = el('div', 'chips'); row.append(lab, chips); paneOf[tab].append(row);
    const buttons = f.opts.map(([v, name]) => { const b = el('button', '', name); b.onclick = () => { f.set(h.build(), v); h.changed(name, f.kind, v); }; if (CMP_KINDS.has(f.kind)) h.cmp.attach(b, () => cmpFor(name, (c) => f.set(c, v))); chips.append(b); return [v, b] as const; });
    syncs.push(() => {
      const cur = f.get(h.build()); for (const [v, b] of buttons) b.setAttribute('aria-pressed', String(v === cur));
      if (f.id === 'eng0') lab.textContent = h.build().mount === 'stacked' ? 'Lower engine' : 'Left engine';
      if (f.id === 'eng1') lab.textContent = h.build().mount === 'stacked' ? 'Upper engine' : 'Right engine';
    });
  }

  // ---- part grades: each model comes in grades with a price (and, for emitters, a service life)
  type GradeRow = { id: string; label: string; tab: 'body' | 'power'; slot: Slot; kind: ChangeKind; list: string[]; part(b: CarBuild, g: string): Part | undefined; get(b: CarBuild): string; set(b: CarBuild, g: string): void };
  const G = (b: CarBuild) => b.grades ?? (b.grades = {});
  const GRADE_ROWS: GradeRow[] = [
    { id: 'g-chassis', label: 'Chassis grade', tab: 'body', slot: 'chassis', kind: 'chassis', list: gradesOf('chassis'), part: (b, g) => CATALOGUE[`chassis:${b.chassis}:${g}`], get: (b) => G(b).chassis ?? 'std', set: (b, g) => (G(b).chassis = g as Grade) },
    { id: 'g-ctrl', label: 'Control grade', tab: 'body', slot: 'control', kind: 'control', list: gradesOf('control'), part: (b, g) => CATALOGUE[`control:${b.control}:${g}`], get: (b) => G(b).control ?? 'std', set: (b, g) => (G(b).control = g as Grade) },
    { id: 'g-e0', label: 'Left engine grade', tab: 'power', slot: 'engine', kind: 'engine', list: gradesOf('engine'), part: (b, g) => CATALOGUE[`engine:${b.engines[0]}:${g}`], get: (b) => G(b).e0 ?? 'std', set: (b, g) => (G(b).e0 = g as Grade) },
    { id: 'g-e1', label: 'Right engine grade', tab: 'power', slot: 'engine', kind: 'engine', list: gradesOf('engine'), part: (b, g) => CATALOGUE[`engine:${b.engines[1]}:${g}`], get: (b) => G(b).e1 ?? 'std', set: (b, g) => (G(b).e1 = g as Grade) },
    { id: 'g-emit', label: 'Emitter type', tab: 'power', slot: 'emitter', kind: 'emitters', list: gradesOf('emitter'), part: (_b, g) => CATALOGUE[`emitter:emitter:${g as EmitterGrade}`], get: (b) => G(b).emitter ?? 'std', set: (b, g) => (G(b).emitter = g as EmitterGrade) },
  ];
  for (const r of GRADE_ROWS) {
    const row = el('div', 'field'), lab = el('span', 'lab', r.label), chips = el('div', 'chips'); row.append(lab, chips); paneOf[r.tab].append(row);
    const buttons = r.list.map((g) => { const b = el('button'); b.onclick = () => { const bd = h.build(), p = r.part(bd, g); r.set(bd, g); h.changed(p?.name ?? g, r.kind, `grade:${g}`); }; h.cmp.attach(b, () => cmpFor(r.part(h.build(), g)?.name ?? g, (c) => r.set(c, g), r.part(h.build(), g)?.note ?? '')); chips.append(b); return [g, b] as const; });
    syncs.push(() => {
      const bd = h.build(), cur = r.get(bd);
      if (r.id === 'g-e0') lab.textContent = bd.mount === 'stacked' ? 'Lower engine grade' : 'Left engine grade';
      if (r.id === 'g-e1') lab.textContent = bd.mount === 'stacked' ? 'Upper engine grade' : 'Right engine grade';
      for (const [g, b] of buttons) { const p = r.part(bd, g); b.textContent = p ? `${p.name} ${money(p.price)}${r.slot === 'emitter' ? ' each' : ''}` : g; b.title = p?.note ?? ''; b.setAttribute('aria-pressed', String(g === cur)); }
    });
  }

  // ---- aero
  paneOf.aero.append(el('p', 'hint', 'Each piece is optional. Fit what the car needs.'));
  const aero = el('div', 'chips'); paneOf.aero.append(aero);
  for (const [k, name] of AERO) {
    const b = el('button', '', name); b.setAttribute('role', 'switch');
    b.onclick = () => { const a = h.build().aero; a[k] = !a[k]; h.changed(`${name} ${a[k] ? 'fitted' : 'removed'}`, 'aero', `${k}:${a[k] ? 'on' : 'off'}`); }; h.cmp.attach(b, () => cmpFor(`${name} ${h.build().aero[k] ? 'removed' : 'fitted'}`, (c) => { c.aero[k] = !c.aero[k]; })); aero.append(b);
    syncs.push(() => b.setAttribute('aria-pressed', String(h.build().aero[k])));
  }

  // ---- paint
  paneOf.paint.append(el('p', 'hint', 'Livery'));
  const sw = el('div', 'swatches'); paneOf.paint.append(sw);
  for (const [id, L] of Object.entries(LIVERIES)) {
    const b = el('button', 'swatch'), bars = el('span', 'bars');
    for (const c of [L.base, L.second, L.accent]) { const i = el('i'); i.style.background = c; bars.append(i); }
    b.append(bars, el('span', 'nm', L.name)); b.onclick = () => { h.build().livery = id; h.changed(L.name, 'livery', id); }; sw.append(b);
    syncs.push(() => b.setAttribute('aria-pressed', String(h.build().livery === id)));
  }

  // ---- the buy strip: what the car on screen still needs, what it costs, and one button that buys it and fits it
  const strip = el('div', 'buy'), lines = el('div', 'lines'), msg = el('div'), run = el('div', 'run'), buyBtn = el('button', 'primary', 'Buy and fit');
  buyBtn.onclick = () => { h.buy(); buyBtn.blur(); }; strip.append(lines, msg, buyBtn, run);
  syncs.push(() => {
    const p = h.plan(); lines.textContent = '';
    for (const l of p.lines) { const r = el('span'); r.append(el('span', '', l.text), el('span', '', money(l.cost))); lines.append(r); }
    buyBtn.hidden = !p.lines.length; buyBtn.disabled = p.cost > p.cash; buyBtn.textContent = `Buy and fit (${money(p.cost)})`;
    msg.className = p.ready ? 'ok' : 'warn';
    msg.textContent = p.ready ? 'Every part is owned and fitted. The car is ready.' : p.cost > p.cash ? `Not ready: ${p.lines.length} part${p.lines.length > 1 ? 's' : ''} to buy and you are ${money(p.cost - p.cash)} short. The car cannot be approved until it is bought.` : 'Not ready: buy the parts above to fit this car. It cannot be approved until then.';
    run.textContent = `Cash ${money(p.cash)}. Running cost about ${money(p.running)} per race (emitters, cooling units and engine servicing), billed each quarter.`;
  });

  root.append(tabs, panes, strip); select('cars');
  return { sync() { for (const f of syncs) f(); }, select };
}
