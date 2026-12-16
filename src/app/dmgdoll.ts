import type { CarBuild } from '../core/types.ts';
import { type CarDiagram, carDiagram } from '../art/car.ts';
import type { Damage } from '../race/damage.ts';

/**
 * The "paper model": a flat top-down drawing of the player's car in the race HUD, every part coloured by its condition.
 * The colour is continuous, not three bands: the hue slides from red (0%) through amber to green (100%) in step with the health, so every 1% is a different colour,
 * and the exact figure is in the caption (the worst part) and in the tooltip of every part. A lost part is drawn as a dashed empty outline.
 */
const NS = 'http://www.w3.org/2000/svg';
export const condColor = (h: number) => { const t = Math.max(0, Math.min(1, h)); return `hsl(${(t * 118).toFixed(1)} 88% ${(43 + Math.sin(t * Math.PI) * 7).toFixed(1)}%)`; };
const NAMES: Record<string, string> = { frontWing: 'Front wing', canards: 'Canards', fenders: 'Fenders', rearWing: 'Rear wing', winglets: 'Winglets', diffuser: 'Diffuser', ctl: 'Control surfaces' };
const dgCache = new Map<string, CarDiagram>();

export interface Doll { update(d: Damage): void; dispose(): void }
/** the paper model is drawn from the player's own car: its outline, wings, emitters and control surfaces are taken from the 3D model (art/car.ts carDiagram), same top-down view */
export function createDoll(host: HTMLElement, b: CarBuild): Doll {
  const key = JSON.stringify(b); let dg = dgCache.get(key); if (!dg) { dg = carDiagram(b); dgCache.set(key, dg); }
  // fit the whole car into the view box, 20 units to the metre
  const all = [...dg.hull, ...dg.canopy, ...Object.values(dg.parts).flat()].flat(), S = 20, M = 5;
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), z0 = Math.min(...all.map((p) => p[1])), z1 = Math.max(...all.map((p) => p[1]));
  const W = (x1 - x0) * S + 2 * M, Hh = (z1 - z0) * S + 2 * M, X = (x: number) => (x1 - x) * S + M /* model +x is the car's left, so mirror: the car's right is on the doll's right, like a view from above with the nose up */, Y = (z: number) => (z1 - z) * S + M;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${Hh.toFixed(1)}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Car condition'); svg.style.aspectRatio = `${W} / ${Hh}`;
  const mk = <K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>, parent: Element = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); parent.append(e); return e; };
  const path = (poly: [number, number][]) => 'M' + poly.map(([x, z]) => `${X(x).toFixed(1)} ${Y(z).toFixed(1)}`).join('L') + 'Z';
  // the paper car: the body in a washed-out version of the car's own livery colour, a centre fold and the canopy
  for (const h of dg.hull) mk('path', { d: path(h), class: 'dl-hull' }).style.fill = `color-mix(in srgb, ${dg.tint} 45%, #ece4ce)`;
  mk('path', { d: `M${X(0)} ${Y(z1)} V${Y(z0)}`, class: 'dl-fold' });
  for (const c of dg.canopy) mk('path', { d: path(c), class: 'dl-cockpit' });
  interface P { els: SVGElement[]; name: string; last: number; title: SVGTitleElement }
  const parts = new Map<string, P>();
  const order = Object.keys(dg.parts).sort((a, c) => (a.startsWith('em') ? 1 : 0) - (c.startsWith('em') ? 1 : 0)); // the emitters are drawn last, on top
  for (const k of order) {
    // an emitter is a round pod: drawn as a circle fitted to its outline
    const round = (poly: [number, number][]): [number, number][] => { const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, r = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2; return Array.from({ length: 24 }, (_, i) => [cx + Math.cos((i / 24) * 6.2832) * r, cz + Math.sin((i / 24) * 6.2832) * r]); };
    const g = mk('g', { class: 'dl-part' }), els = dg.parts[k].map((poly) => mk('path', { d: path(k.startsWith('em') ? round(poly) : poly) }, g) as SVGElement), title = mk('title', {}, g);
    for (const e of els) e.style.fill = condColor(1);
    parts.set(k, { els, name: NAMES[k] ?? (k.startsWith('em') ? `Emitter ${Number(k.slice(2)) + 1}` : k), last: -2, title });
  }
  const cap = document.createElement('div'); cap.className = 'dl-cap'; host.replaceChildren(svg, cap);
  const set = (key: string, h: number | undefined) => {
    const p = parts.get(key); if (!p || h === undefined) return; const pc = Math.max(0, Math.round(h * 100)); if (pc === p.last) return; p.last = pc;
    const gone = h <= 0;
    for (const e of p.els) { e.style.fill = gone ? 'rgba(20,22,28,.35)' : condColor(h); e.classList.toggle('gone', gone); }
    p.title.textContent = `${p.name} · ${gone ? 'lost' : pc + '%'}`;
  };
  let lastCap = '';
  return {
    update(d) {
      d.em.forEach((h, i) => set(`em${i}`, h)); for (const k of Object.keys(d.aero)) set(k, d.aero[k]); set('ctl', d.ctl);
      // the caption names the worst part with its exact figure
      let worst = 1, name = ''; const see = (key: string, h: number) => { if (h < worst) { worst = h; name = parts.get(key)?.name ?? key; } };
      d.em.forEach((h, i) => see(`em${i}`, h)); for (const k of Object.keys(d.aero)) see(k, d.aero[k]); see('ctl', d.ctl);
      const text = worst >= 0.995 ? 'CAR SOUND' : `${name.toUpperCase()} · ${worst <= 0 ? 'LOST' : Math.round(worst * 100) + '%'}`;
      if (text !== lastCap) { lastCap = text; cap.textContent = text; cap.style.color = worst >= 0.995 ? '' : condColor(worst); }
    },
    dispose() { host.replaceChildren(); },
  };
}
