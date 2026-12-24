import type { Aero, CarBuild } from '../core/types.ts';
import { LIVERIES, MOUNTS, PRESETS, clone } from '../core/build.ts';
import type { createCompare } from './compare.ts';
import { CATALOGUE, EMITTER_GRADE_LIST, GRADES, LEAGUE_NAMES, UPKEEP, aeroStyle, engineRisk, gradeName, lockReason, money, type Access, type Part, type Upkeep, priceOf } from '../core/parts.ts';
import { AERO_STYLES, ASSIST_MODELS, CHASSIS_MODELS, CONTROL_MODELS, EMITTER_MODELS, ENGINE_MODELS, FRAME_MODELS, MAKERS, type AeroStyle, type ChassisId, type ControlId, type EmitterId, type EngineId, type FrameId, type AssistId } from '../core/models.ts';

/**
 * The workshop's parts bench: a tabbed garage panel to browse every part by maker and fit it (cars, chassis, engines, control, emitters, aero, extras, paint).
 * It only edits the build it is given; the caller saves, rebuilds the 3D car and lets the mechanic comment. A part the team may not buy yet can be looked at
 * (hover for the comparison) but not fitted, unless one is already owned.
 */
export interface GarageHooks {
  build(): CarBuild;
  replace(b: CarBuild, label: string, id: string): void;
  changed(label: string, kind: ChangeKind, value: string): void;
  /** what the current build still needs buying, and whether the team can afford it */
  plan(): { lines: { text: string; cost: number; locked?: string }[]; cost: number; cash: number; ready: boolean; running: number };
  buy(): void;
  /** the part comparison card (shared with the parts store) */
  cmp: ReturnType<typeof createCompare>;
  access(): Access;
  owned(): Record<string, number>;
  /** the team owes the lender: full servicing is off the table */
  indebted(): boolean;
  /** testing only: open every part */
  unlockAll(on: boolean): void;
}
export type ChangeKind = 'preset' | 'chassis' | 'mount' | 'engine' | 'emitters' | 'control' | 'finish' | 'livery' | 'aero';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export const lockText = (p: Part, why: 'league' | 'sponsor' | 'partner') => {
  const who = `${MAKERS[p.maker].name} ${p.partner ? 'Partners' : 'sponsors'} only`;
  return why === 'league' ? `Opens in ${LEAGUE_NAMES[p.lvl]}${p.sponsor ? `, ${who}` : ''}` : who;
};

/** one thing that can be chosen: the part that stands for it, how to put it on a build, and whether it is on now */
interface Choice { key: string; name: string; part: Part | null; note: string; kind: ChangeKind; fit(c: CarBuild): void; on(c: CarBuild): boolean }

export function buildGarage(root: HTMLElement, h: GarageHooks) {
  const cmpFor = (title: string, mut: (c: CarBuild) => void, note = '') => { const cur = h.build(), cand = clone(cur); mut(cand); return { title, note, cur, cand: JSON.stringify(cand) === JSON.stringify(cur) ? null : cand }; };
  const G = (b: CarBuild) => b.grades ?? (b.grades = {});
  const TABS = [['cars', 'Cars'], ['chassis', 'Chassis'], ['engines', 'Engines'], ['control', 'Control'], ['emitters', 'Emitters'], ['aero', 'Aero'], ['extras', 'Assists'], ['paint', 'Paint']] as const;

  root.textContent = '';
  const tabs = el('div', 'tabs'), panes = el('div', 'panes'); tabs.setAttribute('role', 'tablist');
  const paneOf: Record<string, HTMLElement> = {}, tabOf: Record<string, HTMLButtonElement> = {}, syncs: (() => void)[] = [];
  for (const [id, name] of TABS) {
    const t = el('button', '', name); t.setAttribute('role', 'tab'); tabOf[id] = t; tabs.append(t);
    const p = el('div', 'pane'); paneOf[id] = p; panes.append(p);
    t.onclick = () => select(id);
  }
  function select(id: string) { for (const [k] of TABS) { paneOf[k].hidden = k !== id; tabOf[k].setAttribute('aria-selected', String(k === id)); } h.cmp.hide(); }

  /** why a part cannot be fitted right now (an owned one always can) */
  /** an owned part can always be fitted, except a sponsor's part once the deal is gone */
  const blocked = (p: Part | null) => { if (!p) return null; const why = lockReason(p, h.access()); return !why || (why === 'league' && (h.owned()[p.id] ?? 0) > 0) ? null : lockText(p, why); };

  function choose(c: Choice) {
    const why = blocked(c.part); if (why) return;
    c.fit(h.build()); h.changed(c.name, c.kind, c.key);
  }
  function wire(b: HTMLButtonElement, get: () => Choice) {
    b.onclick = () => choose(get());
    h.cmp.attach(b, () => { const c = get(), p = c.part, why = blocked(p); return cmpFor(c.name, c.fit, [p ? `${MAKERS[p.maker].name}. ${c.note}` : c.note, why].filter(Boolean).join(' ')); });
  }
  /** a heading and a list of part cards */
  function cards(pane: HTMLElement, title: string, list: () => Choice[]) {
    const row = el('div', 'field'), wrap = el('div', 'partlist'); row.append(el('span', 'lab', title), wrap); pane.append(row);
    const items = list().map((c0, i) => {
      const b = el('button', 'partcard'), dot = el('i'), nm = el('b', '', c0.name), tag = el('em'), sub = el('small');
      b.append(dot, nm, tag, sub); wrap.append(b); wire(b, () => list()[i]);
      return { b, dot, tag, sub };
    });
    syncs.push(() => {
      const bd = h.build();
      list().forEach((c, i) => {
        const { b, dot, tag, sub } = items[i], p = c.part, on = c.on(bd), why = blocked(p), own = p ? (h.owned()[p.id] ?? 0) > 0 : true;
        dot.style.background = p ? MAKERS[p.maker].accent : 'transparent';
        sub.textContent = p ? `${MAKERS[p.maker].name} \u00b7 ${c.note}` : c.note;
        tag.textContent = why ?? (on ? 'Fitted' : own ? 'Owned' : p ? money(priceOf(p, h.access())) + (p.slot === 'emitter' ? ' each' : '') : '');
        b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-disabled', String(!!why));
      });
    });
  }
  /** a row of small buttons */
  function chips(pane: HTMLElement, title: string | (() => string), list: () => Choice[], opts: { price?: boolean; shown?: (b: CarBuild) => boolean; barred?: (c: Choice) => string | null } = {}) {
    const row = el('div', 'field'), lab = el('span', 'lab'), wrap = el('div', 'chips'); row.append(lab, wrap); pane.append(row);
    const items = list().map((_c, i) => { const b = el('button'); wrap.append(b); wire(b, () => list()[i]); if (opts.barred) { const go = b.onclick!; b.onclick = (ev) => { if (!opts.barred!(list()[i])) go.call(b, ev); }; } return b; });
    syncs.push(() => {
      const bd = h.build(); row.hidden = opts.shown ? !opts.shown(bd) : false;
      lab.textContent = typeof title === 'string' ? title : title();
      list().forEach((c, i) => {
        const b = items[i], why = blocked(c.part) ?? opts.barred?.(c) ?? null;
        b.textContent = opts.price && c.part ? `${c.name} ${money(priceOf(c.part, h.access()))}${why ? ' \u00b7 locked' : ''}` : why ? `${c.name} \u00b7 locked` : c.name;
        b.title = why ?? c.note; b.setAttribute('aria-pressed', String(c.on(bd))); b.setAttribute('aria-disabled', String(!!why));
      });
    });
  }

  // ---- cars (example builds)
  const ex = el('div', 'cards'); paneOf.cars.append(el('p', 'hint', 'Start from an example car, then change anything.'), ex);
  for (const p of PRESETS) {
    const b = el('button', 'card'), n = el('b', '', p.name), s = el('span', '', p.note); b.dataset.id = p.id; b.append(n, s);
    b.onclick = () => h.replace(clone(p.build), p.name, p.id); ex.append(b);
  }
  syncs.push(() => ex.querySelectorAll<HTMLButtonElement>('button').forEach((x) => x.setAttribute('aria-pressed', String(JSON.stringify(PRESETS.find((p) => p.id === x.dataset.id)!.build) === JSON.stringify(h.build())))));

  // ---- chassis
  const plain = (name: string, kind: ChangeKind, key: string, fit: (c: CarBuild) => void, on: (c: CarBuild) => boolean, note = ''): Choice => ({ key, name, kind, fit, on, note, part: null });
  chips(paneOf.chassis, 'Finish', () => ([['feeder', 'Feeder league'], ['league1', 'League One']] as const).map(([v, n]) => plain(n, 'finish', v, (c) => (c.finish = v), (c) => c.finish === v)));
  chips(paneOf.chassis, 'Engine mount', () => Object.entries(MOUNTS).map(([v, n]) => plain(n, 'mount', v, (c) => (c.mount = v as CarBuild['mount']), (c) => c.mount === v)));
  chips(paneOf.chassis, () => `${CHASSIS_MODELS[h.build().chassis].name} build quality`, () => GRADES.map((g) => ({ key: `grade:${g}`, name: gradeName(g), kind: 'chassis' as const, part: CATALOGUE[`chassis:${h.build().chassis}:${g}`], note: CATALOGUE[`chassis:${h.build().chassis}:${g}`].note, fit: (c: CarBuild) => (G(c).chassis = g), on: (c: CarBuild) => (c.grades?.chassis ?? 'std') === g })), { price: true });
  chips(paneOf.chassis, 'Construction', () => [plain('Standard', 'chassis', 'frame:std', (c) => delete c.frame, (c) => !c.frame, 'No extra bracing, nothing shaved off.'),
    ...(Object.keys(FRAME_MODELS) as FrameId[]).map((f) => ({ key: `frame:${f}`, name: f === 'light' ? 'Lightweight' : 'Reinforced', kind: 'chassis' as const, part: CATALOGUE[`frame:${f}:std`], note: FRAME_MODELS[f].note, fit: (c: CarBuild) => (c.frame = f), on: (c: CarBuild) => c.frame === f }))], { price: true });
  cards(paneOf.chassis, 'Chassis', () => (Object.keys(CHASSIS_MODELS) as ChassisId[]).map((m) => ({ key: m, name: CHASSIS_MODELS[m].name, kind: 'chassis' as const, part: CATALOGUE[`chassis:${m}:std`], note: CHASSIS_MODELS[m].note, fit: (c: CarBuild) => { c.chassis = m; G(c).chassis = 'std'; }, on: (c: CarBuild) => c.chassis === m })));

  // ---- engines: the two are chosen independently, or both at once
  let which: 'both' | 0 | 1 = 'both';
  const sides = (): (0 | 1)[] => (which === 'both' ? [0, 1] : [which]);
  const sideName = (i: 0 | 1) => (h.build().mount === 'stacked' ? ['Lower', 'Upper'] : ['Left', 'Right'])[i];
  const pick = el('div', 'field'), pickLab = el('span', 'lab', 'Fit to'), pickChips = el('div', 'chips'); pick.append(pickLab, pickChips); paneOf.engines.append(pick);
  const picks = (['both', 0, 1] as const).map((w) => { const b = el('button'); b.onclick = () => { which = w; for (const f of syncs) f(); }; pickChips.append(b); return [w, b] as const; });
  syncs.push(() => { for (const [w, b] of picks) { b.textContent = w === 'both' ? 'Both engines' : `${sideName(w)}: ${ENGINE_MODELS[h.build().engines[w]].name}`; b.setAttribute('aria-pressed', String(w === which)); } });
  const gradeKey = (i: 0 | 1) => (i ? 'e1' : 'e0');
  chips(paneOf.engines, 'Engine quality', () => GRADES.map((g) => { const m = h.build().engines[sides()[0]], p = CATALOGUE[`engine:${m}:${g}`]; return { key: `grade:${g}`, name: gradeName(g), kind: 'engine' as const, part: p, note: p.note, fit: (c: CarBuild) => { for (const i of sides()) G(c)[gradeKey(i)] = g; }, on: (c: CarBuild) => sides().every((i) => (c.grades?.[gradeKey(i)] ?? 'std') === g) }; }), { price: true });
  chips(paneOf.engines, 'Maintenance', () => (Object.keys(UPKEEP) as Upkeep[]).map((u) => plain(UPKEEP[u].name, 'engine', `upkeep:${u}`, (c) => (u === 'full' ? delete c.upkeep : (c.upkeep = u)), (c) => (c.upkeep ?? 'full') === u, UPKEEP[u].note)), { barred: (c) => (c.key === 'upkeep:full' && h.indebted() ? 'Not allowed while the team owes the lender.' : null) });
  const risk = el('p', 'hint risk'); paneOf.engines.append(risk);
  syncs.push(() => {
    const b = h.build(), u = UPKEEP[b.upkeep ?? 'full']; risk.textContent = u.note; risk.classList.toggle('warn', u.fade > 0);
    if (u.fade > 0) risk.textContent += ' Chance each race: ' + ([0, 1] as const).map((i) => { const r = engineRisk(b, i); return `${sideName(i).toLowerCase()} engine fades ${Math.round(r.fade * 100)}%, fails ${Math.round(r.fail * 100)}%`; }).join('; ') + '.';
  });
  cards(paneOf.engines, 'Engines', () => (Object.keys(ENGINE_MODELS) as EngineId[]).map((m) => ({ key: m, name: ENGINE_MODELS[m].name, kind: 'engine' as const, part: CATALOGUE[`engine:${m}:std`], note: `${ENGINE_MODELS[m].note} ${ENGINE_MODELS[m].teu} coolers.`, fit: (c: CarBuild) => { for (const i of sides()) { c.engines[i] = m; G(c)[gradeKey(i)] = 'std'; } }, on: (c: CarBuild) => sides().every((i) => c.engines[i] === m) })));

  // ---- control surfaces: always a matched pair
  chips(paneOf.control, () => `${CONTROL_MODELS[h.build().control].name} quality`, () => GRADES.map((g) => { const p = CATALOGUE[`control:${h.build().control}:${g}`]; return { key: `grade:${g}`, name: gradeName(g), kind: 'control' as const, part: p, note: p.note, fit: (c: CarBuild) => (G(c).control = g), on: (c: CarBuild) => (c.grades?.control ?? 'std') === g }; }), { price: true });
  cards(paneOf.control, 'Control surfaces (a matched pair)', () => (Object.keys(CONTROL_MODELS) as ControlId[]).map((m) => ({ key: m, name: CONTROL_MODELS[m].name, kind: 'control' as const, part: CATALOGUE[`control:${m}:std`], note: CONTROL_MODELS[m].note, fit: (c: CarBuild) => { c.control = m; G(c).control = 'std'; }, on: (c: CarBuild) => c.control === m })));

  // ---- emitters: one matching model all round
  chips(paneOf.emitters, 'How many', () => ([4, 5, 6, 7, 8] as const).map((n) => plain(String(n), 'emitters', String(n), (c) => (c.emitters = n), (c) => c.emitters === n)));
  chips(paneOf.emitters, 'Standard emitter type', () => EMITTER_GRADE_LIST.map((g) => { const p = CATALOGUE[`emitter:emitter:${g}`]; return { key: `grade:${g}`, name: p.name, kind: 'emitters' as const, part: p, note: p.note, fit: (c: CarBuild) => { delete c.emitterModel; G(c).emitter = g; }, on: (c: CarBuild) => !c.emitterModel && (c.grades?.emitter ?? 'std') === g }; }), { price: true });
  cards(paneOf.emitters, 'Emitters (all matching)', () => (Object.keys(EMITTER_MODELS) as EmitterId[]).map((m) => ({ key: m, name: EMITTER_MODELS[m].name, kind: 'emitters' as const, part: CATALOGUE[m === 'emitter' ? 'emitter:emitter:std' : `emitter:${m}:std`], note: `${EMITTER_MODELS[m].note} Lasts ${EMITTER_MODELS[m].life} races.`, fit: (c: CarBuild) => { if (m === 'emitter') delete c.emitterModel; else c.emitterModel = m; }, on: (c: CarBuild) => (c.emitterModel ?? 'emitter') === m })));

  // ---- aero: each piece is optional, and comes in maker styles
  const AERO = [['frontWing', 'Front wing'], ['canards', 'Canards'], ['fenders', 'Fenders'], ['rearWing', 'Rear wing'], ['winglets', 'Winglets'], ['diffuser', 'Diffuser']] as const;
  paneOf.aero.append(el('p', 'hint', 'Each piece is optional. Pick a maker\u2019s version, or leave it off.'));
  for (const [k, name] of AERO) chips(paneOf.aero, name, () => [
    plain('Off', 'aero', `${k}:off`, (c) => (c.aero[k as keyof Aero] = false), (c) => !c.aero[k], `No ${name.toLowerCase()}.`),
    ...(Object.keys(AERO_STYLES) as AeroStyle[]).filter((s) => CATALOGUE[`aero:${k}:${s}`]).map((s) => ({ key: `${k}:${s}`, name: AERO_STYLES[s].name || 'Standard', kind: 'aero' as const, part: CATALOGUE[`aero:${k}:${s}`], note: AERO_STYLES[s].note, fit: (c: CarBuild) => { c.aero[k] = true; if (s === 'std') delete c.aeroStyles?.[k]; else c.aeroStyles = { ...c.aeroStyles, [k]: s }; }, on: (c: CarBuild) => c.aero[k] && aeroStyle(c, k) === s })),
  ]);

  // ---- driver assists
  cards(paneOf.extras, 'Driver-assist kit', () => [plain('Built-in', 'control', 'assist:none', (c) => delete c.assist, (c) => !c.assist, 'What the car came with: steady, a bit ordinary.'),
    ...(Object.keys(ASSIST_MODELS) as AssistId[]).map((a) => ({ key: `assist:${a}`, name: ASSIST_MODELS[a].name, kind: 'control' as const, part: CATALOGUE[`assist:${a}:std`], note: ASSIST_MODELS[a].note, fit: (c: CarBuild) => (c.assist = a), on: (c: CarBuild) => c.assist === a }))]);

  // ---- paint
  paneOf.paint.append(el('p', 'hint', 'Livery'));
  const sw = el('div', 'swatches'); paneOf.paint.append(sw);
  for (const [id, L] of Object.entries(LIVERIES)) {
    const b = el('button', 'swatch'), bars = el('span', 'bars'), maker = L.company;
    if (maker) syncs.push(() => (b.hidden = !h.access().all && !h.access().colours?.includes(maker)));
    for (const c of [L.base, L.second, L.accent]) { const i = el('i'); i.style.background = c; bars.append(i); }
    b.append(bars, el('span', 'nm', L.name)); b.onclick = () => { h.build().livery = id; h.changed(L.name, 'livery', id); }; sw.append(b);
    syncs.push(() => b.setAttribute('aria-pressed', String(h.build().livery === id)));
  }

  // ---- the buy strip: what the car on screen still needs, what it costs, and one button that buys it and fits it
  const strip = el('div', 'buy'), lines = el('div', 'lines'), msg = el('div'), run = el('div', 'run'), buyBtn = el('button', 'primary', 'Buy and fit');
  const test = el('label', 'testing'), box = el('input'); box.type = 'checkbox'; box.onchange = () => h.unlockAll(box.checked); test.append(box, document.createTextNode(' Testing only: unlock every part'));
  buyBtn.onclick = () => { h.buy(); buyBtn.blur(); }; strip.append(lines, msg, buyBtn, run, test);
  syncs.push(() => {
    const p = h.plan(); lines.textContent = ''; box.checked = !!h.access().all;
    for (const l of p.lines) { const r = el('span'); r.append(el('span', '', l.locked ? `${l.text} (${l.locked})` : l.text), el('span', '', money(l.cost))); lines.append(r); }
    const locked = p.lines.some((l) => l.locked);
    buyBtn.hidden = !p.lines.length; buyBtn.disabled = locked || p.cost > p.cash; buyBtn.textContent = `Buy and fit (${money(p.cost)})`;
    msg.className = p.ready ? 'ok' : 'warn';
    msg.textContent = p.ready ? 'Every part is owned and fitted. The car is ready.' : locked ? 'Not ready: this car uses a part you cannot buy yet. Choose something else.' : p.cost > p.cash ? `Not ready: ${p.lines.length} part${p.lines.length > 1 ? 's' : ''} to buy and you are ${money(p.cost - p.cash)} short. The car cannot be approved until it is bought.` : 'Not ready: buy the parts above to fit this car. It cannot be approved until then.';
    run.textContent = `Cash ${money(p.cash)}. Running cost about ${money(p.running)} per race (emitters, cooling units and engine servicing), billed each quarter.`;
  });

  root.append(tabs, panes, strip); select('cars');
  return { sync() { for (const f of syncs) f(); }, select };
}
