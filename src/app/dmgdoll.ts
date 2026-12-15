import type { CarBuild } from '../core/types.ts';
import { emitterLayout } from '../core/build.ts';
import type { Damage } from '../race/damage.ts';

/**
 * The "paper model": a flat top-down drawing of the player's car in the race HUD, every part coloured by its condition.
 * The colour is continuous, not three bands: the hue slides from red (0%) through amber to green (100%) in step with the health, so every 1% is a different colour,
 * and the exact figure is in the caption (the worst part) and in the tooltip of every part. A lost part is drawn as a dashed empty outline.
 */
const NS = 'http://www.w3.org/2000/svg';
export const condColor = (h: number) => { const t = Math.max(0, Math.min(1, h)); return `hsl(${(t * 118).toFixed(1)} 88% ${(43 + Math.sin(t * Math.PI) * 7).toFixed(1)}%)`; };
const X = (x: number) => 60 + x * 22, Y = (z: number) => 88 - z * 24;

export interface Doll { update(d: Damage): void; dispose(): void }
export function createDoll(host: HTMLElement, b: CarBuild): Doll {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 120 160'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Car condition');
  const mk = <K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>, parent: Element = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); parent.append(e); return e; };
  // the paper car itself: a pale hull with fold lines, drawn under the parts
  mk('path', { d: 'M60 8 L66 30 L72 60 L73 100 L70 130 L66 142 L54 142 L47 130 L47 100 L48 60 L54 30 Z', class: 'dl-hull' });
  mk('path', { d: 'M60 8 V142 M54 30 H66 M48 60 H72 M47 100 H73', class: 'dl-fold' });
  mk('ellipse', { cx: 60, cy: 74, rx: 5, ry: 12, class: 'dl-cockpit' });
  interface P { els: SVGElement[]; name: string; last: number; title: SVGTitleElement[] }
  const parts = new Map<string, P>();
  const part = (key: string, name: string, shapes: { tag: 'rect' | 'circle' | 'path'; at: Record<string, string | number> }[]) => {
    const g = mk('g', { class: 'dl-part' }), els = shapes.map((s) => mk(s.tag, s.at, g) as SVGElement), title = mk('title', {}, g); parts.set(key, { els, name, last: -2, title: [title] }); void title;
  };
  const reach = b.mount === 'spaced' ? 1.32 : b.chassis === 'maul' ? 1.15 : 1.08, lay = emitterLayout(b.emitters);
  if (b.aero.frontWing) part('frontWing', 'Front wing', [{ tag: 'rect', at: { x: 32, y: 14, width: 56, height: 7, rx: 1.5 } }]);
  if (b.aero.canards) part('canards', 'Canards', [-1, 1].map((s) => ({ tag: 'path' as const, at: { d: `M${60 + s * 6} 30 L${60 + s * 18} 36 L${60 + s * 18} 40 L${60 + s * 6} 36 Z` } })));
  if (b.aero.fenders) part('fenders', 'Fenders', [-1, 1].map((s) => ({ tag: 'rect' as const, at: { x: X(s * reach) + s * 9 - 2, y: Y(lay[0][1]) - 13, width: 4, height: 26, rx: 2 } })));
  if (b.aero.rearWing) part('rearWing', 'Rear wing', [{ tag: 'rect', at: { x: 32, y: 150, width: 56, height: 7, rx: 1.5 } }]);
  if (b.aero.winglets) part('winglets', 'Winglets', [-1, 1].map((s) => ({ tag: 'rect' as const, at: { x: X(s * 1.3) - 2, y: 134, width: 4, height: 15, rx: 1.5 } })));
  if (b.aero.diffuser) part('diffuser', 'Diffuser', [{ tag: 'rect', at: { x: 49, y: 134, width: 22, height: 9, rx: 1 } }]);
  part('ctl', 'Control surfaces', [-1, 1].map((s) => ({ tag: 'path' as const, at: { d: `M${60 + s * 40} 116 L${60 + s * 44} 136 L${60 + s * 36} 134 Z` } })));
  lay.forEach(([sx], i) => part(`em${i}`, `Emitter ${i + 1}`, [{ tag: 'circle', at: { cx: X(sx * reach), cy: Y(lay[i][1]), r: 6.4 } }]));
  const cap = document.createElement('div'); cap.className = 'dl-cap'; host.replaceChildren(svg, cap);
  const set = (key: string, h: number | undefined) => {
    const p = parts.get(key); if (!p || h === undefined) return; const pc = Math.max(0, Math.round(h * 100)); if (pc === p.last) return; p.last = pc;
    const gone = h <= 0;
    for (const e of p.els) { e.style.fill = gone ? 'rgba(20,22,28,.35)' : condColor(h); e.classList.toggle('gone', gone); }
    p.title[0].textContent = `${p.name} · ${gone ? 'lost' : pc + '%'}`;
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
