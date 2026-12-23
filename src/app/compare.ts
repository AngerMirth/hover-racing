import type { CarBuild, EngineId, ChassisId, ControlId } from '../core/types.ts';
import type { AeroStyle, AssistId, EmitterId, FrameId } from '../core/models.ts';
import { clone } from '../core/build.ts';
import { carStats } from '../core/stats.ts';
import { money, required, type Part } from '../core/parts.ts';

/**
 * The part comparison card: hover (or focus) any option and a card slides out beside the drawer showing what it would do to the car against what is fitted now:
 * a bar per stat (green = better, red = worse), plus what it costs to fit and what it does to the running cost. Pure presentation over `carStats`; nothing here changes the build.
 */
const STATS: { name: string; get: (s: ReturnType<typeof carStats>) => number; lowerBetter?: boolean }[] = [
  { name: 'Acceleration', get: (s) => s.thrust }, { name: 'Top speed', get: (s) => s.topSpeed }, { name: 'Cornering', get: (s) => s.turn }, { name: 'Stability', get: (s) => s.stability },
  { name: 'Grip', get: (s) => s.grip }, { name: 'Braking', get: (s) => s.brake }, { name: 'Lift', get: (s) => s.lift },
  { name: 'Toughness', get: (s) => s.tough }, { name: 'Power delivery', get: (s) => s.spool }, { name: 'Steering response', get: (s) => s.steer * (0.75 + 0.35 * s.response) }, { name: 'Steering accuracy', get: (s) => Math.min(0.8, s.precision) }, { name: 'Slide control', get: (s) => 0.94 + 0.12 * s.steady },
  { name: 'Cushion travel', get: (s) => 0.6 + s.travel }, { name: 'Sideways hold', get: (s) => s.hold }, { name: 'Drag', get: (s) => s.drag, lowerBetter: true }, { name: 'Mass', get: (s) => s.mass, lowerBetter: true },
];

/** the car with one catalogue part fitted in place of what it has in that slot (engines go to the left/lower mount); null when the car already has exactly that part */
export function withPart(b: CarBuild, p: Part): CarBuild | null {
  const c = clone(b); c.grades = { ...(c.grades ?? {}) };
  if (p.slot === 'chassis') { c.chassis = p.model as ChassisId; c.grades.chassis = p.grade as never; }
  else if (p.slot === 'engine') { c.engines = [p.model as EngineId, c.engines[1]]; c.grades.e0 = p.grade as never; }
  else if (p.slot === 'control') { c.control = p.model as ControlId; c.grades.control = p.grade as never; }
  else if (p.slot === 'emitter') { c.emitterModel = p.model === 'emitter' ? undefined : (p.model as EmitterId); if (p.model === 'emitter') c.grades.emitter = p.grade as never; }
  else if (p.slot === 'frame') c.frame = p.model as FrameId;
  else if (p.slot === 'assist') c.assist = p.model as AssistId;
  else { (c.aero as unknown as Record<string, boolean>)[p.model] = true; c.aeroStyles = { ...(c.aeroStyles ?? {}), [p.model]: p.grade as AeroStyle }; }
  return JSON.stringify(required(c)) === JSON.stringify(required(b)) ? null : c;
}

const CORE = new Set(['Acceleration', 'Top speed', 'Cornering', 'Stability', 'Mass']);
export interface CompareInfo { cost: number; running: number }
export function createCompare(info: (b: CarBuild) => CompareInfo) {
  const card = document.createElement('aside'); card.id = 'cmp'; card.hidden = true; card.setAttribute('aria-hidden', 'true'); document.body.append(card);
  const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  const pct = (d: number) => `${d > 0 ? '+' : ''}${(d * 100).toFixed(Math.abs(d) < 0.1 ? 1 : 0)}%`;
  function show(anchor: HTMLElement, title: string, note: string, cur: CarBuild, cand: CarBuild | null) {
    card.textContent = ''; card.append(mk('h4', '', title)); if (note) card.append(mk('p', 'note', note));
    if (!cand) card.append(mk('p', 'eq', 'Fitted to the car now.'));
    else {
      const a = carStats(cur), b = carStats(cand);
      for (const S of STATS) {
        const x = S.get(a), y = S.get(b), d = (y - x) / Math.max(Math.abs(x), 1e-6), good = S.lowerBetter ? -d : d, eff = Math.abs(d) < 0.0005 ? 0 : good;
        if (eff === 0 && !CORE.has(S.name)) continue;
        const row = mk('div', 'srow'), bar = mk('span', 'bar'), fill = mk('i', eff > 0 ? 'up' : eff < 0 ? 'dn' : '');
        fill.style.width = `${Math.min(50, (Math.abs(eff) / 0.12) * 50)}%`; bar.append(fill);
        row.append(mk('span', 'sn', S.name), bar, mk('span', 'sv' + (eff > 0 ? ' up' : eff < 0 ? ' dn' : ''), eff === 0 ? '–' : pct(d))); card.append(row);
      }
      const i0 = info(cur), i1 = info(cand), dr = i1.running - i0.running;
      const cost = mk('div', 'crow'); cost.append(mk('span', '', 'Cost to fit'), mk('b', '', i1.cost ? money(i1.cost) : 'owned')); card.append(cost);
      const run = mk('div', 'crow'); run.append(mk('span', '', 'Running cost per race'), mk('b', dr > 0 ? 'dn' : dr < 0 ? 'up' : '', `${money(i1.running)}${dr ? ` (${dr > 0 ? '+' : '-'}${money(Math.abs(dr))})` : ''}`)); card.append(run);
    }
    card.hidden = false;
    const dr = document.getElementById('drawer')?.getBoundingClientRect(), r = anchor.getBoundingClientRect(), W = card.offsetWidth, H = card.offsetHeight;
    const right = dr && dr.left > W + 16 ? dr.left - 10 : Math.min(innerWidth - 8, r.right + W + 10);
    card.style.left = `${Math.max(8, right - W)}px`; card.style.top = `${Math.max(8, Math.min(innerHeight - H - 8, r.top - 6))}px`;
  }
  const hide = () => { card.hidden = true; };
  /** wire an element so hovering or focusing it shows the comparison; `get` is evaluated at that moment so it follows the build */
  function attach(elx: HTMLElement, get: () => { title: string; note: string; cur: CarBuild; cand: CarBuild | null }) {
    const on = () => { const g = get(); show(elx, g.title, g.note, g.cur, g.cand); };
    elx.addEventListener('pointerenter', on); elx.addEventListener('focus', on); elx.addEventListener('pointerleave', hide); elx.addEventListener('blur', hide); elx.addEventListener('click', () => setTimeout(() => { if (!card.hidden) on(); }, 0));
  }
  return { show, hide, attach };
}
