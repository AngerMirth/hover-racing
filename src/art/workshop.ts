import { INK } from './tokens.ts';
import { blink, flyby, glance, headRoll, lampSway, motes, sun } from './life.ts';
import { MOODS, type Mood, mechanicSvg } from './mechanic.ts';

const rect = (x: number, y: number, w: number, h: number, f: string, sw = 4, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${INK}" stroke-width="${sw}"/>`;
const path = (d: string, f: string, sw = 4) => `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const label = (x: number, y: number, t: string, size: number, f: string, extra = '') => `<text x="${x}" y="${y}" fill="${f}" font-family="'Chakra Petch','Arial Narrow',sans-serif" font-weight="700" font-size="${size}" ${extra}>${t}</text>`;

const spanner = (x: number, y: number, len: number) => path(`M${x - 5} ${y + 16} L${x - 5} ${y + len} a10 10 0 1 0 10 0 L${x + 5} ${y + 16} q14 -8 6 -24 l-6 12 -10 0 -6 -12 q-8 16 6 24z`, '#aeb8c4', 3);
const emitter = (x: number, y: number) => `${path(`M${x - 44} ${y} v-14 a44 12 0 0 1 88 0 v14 a44 12 0 0 1 -88 0z`, '#22262e', 3)}<ellipse cx="${x}" cy="${y - 15}" rx="26" ry="7" fill="#aab4c0" stroke="${INK}" stroke-width="3"/><path d="M${x - 40} ${y + 1} a40 10 0 0 0 80 0" fill="none" stroke="#f2a900" stroke-width="4"/>`;
const teu = (x: number, y: number) => `${rect(x, y, 78, 48, '#d3d0c3', 3, 5)}${seq(6, (i) => `<path d="M${x + 12 + i * 11} ${y + 10}v28" stroke="#4a4f57" stroke-width="4"/>`)}${rect(x + 18, y - 8, 42, 9, '#2a2e36', 3, 4)}<rect x="${x + 3}" y="${y + 40}" width="72" height="5" fill="#12c2b4"/>`;

function backdrop() {
  const floor = seq(19, (i) => { const x = 800 + (i - 9) * 190; return `<path d="M${800 + (x - 800) * 0.298} 500 L${800 + (x - 800) * 1.2} 1015" stroke="#14121f" stroke-opacity=".35" stroke-width="3"/>`; });
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A small, worn race team workshop at night">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a5f6e"/><stop offset="1" stop-color="#6f9aa2"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b9488"/><stop offset="1" stop-color="#c9bfae"/></linearGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d9cf0"/><stop offset="0.7" stop-color="#ffd7a0"/><stop offset="1" stop-color="#ffb870"/></linearGradient>
    <linearGradient id="sunpatch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".62"/><stop offset="1" stop-color="#ffe3a0" stop-opacity="0"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".55"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1600" height="500" fill="url(#wall)"/>
  ${seq(17, (i) => `<path d="M${i * 100} 0V500" stroke="#2c4752" stroke-width="3"/><path d="M${i * 100 + 5} 0V500" stroke="#8fb4b8" stroke-width="2" opacity=".5"/>`)}
  <!-- roller door half open onto the night -->
  ${rect(60, 108, 400, 392, '#14121f', 8)}
  <rect x="72" y="250" width="376" height="246" fill="url(#sky)"/>
  <clipPath id="doorclip"><rect x="72" y="250" width="376" height="246"/></clipPath>
  <g clip-path="url(#doorclip)"><g class="cloud" data-o="40" data-y="290" data-s="9"><ellipse cx="0" cy="0" rx="46" ry="12" fill="#fff6e4" opacity=".9"/><ellipse cx="-22" cy="-8" rx="26" ry="10" fill="#fff6e4" opacity=".9"/><ellipse cx="20" cy="-9" rx="28" ry="11" fill="#fff6e4" opacity=".9"/></g><g class="cloud" data-o="300" data-y="322" data-s="6"><ellipse cx="0" cy="0" rx="46" ry="12" fill="#fff6e4" opacity=".9"/><ellipse cx="-22" cy="-8" rx="26" ry="10" fill="#fff6e4" opacity=".9"/><ellipse cx="20" cy="-9" rx="28" ry="11" fill="#fff6e4" opacity=".9"/></g><g class="cloud" data-o="500" data-y="275" data-s="12"><ellipse cx="0" cy="0" rx="46" ry="12" fill="#fff6e4" opacity=".9"/><ellipse cx="-22" cy="-8" rx="26" ry="10" fill="#fff6e4" opacity=".9"/><ellipse cx="20" cy="-9" rx="28" ry="11" fill="#fff6e4" opacity=".9"/></g><g class="fly" visibility="hidden"><path d="M0 0 l30 -3 l12 3 l-12 4 l-30 -1z" fill="#e8412f" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-4 1 h-30" stroke="#fff" stroke-width="2.5" opacity=".75"/></g></g>
  ${seq(11, (i) => { const x = 74 + i * 34, h = 50 + ((i * 53) % 110); return `<rect x="${x}" y="${496 - h}" width="31" height="${h}" fill="#6d5c96"/>${seq(4, (k) => `<rect x="${x + 6 + (k % 2) * 13}" y="${506 - h + Math.floor(k / 2) * 18}" width="6" height="8" fill="${(i + k) % 3 ? '#ffeab8' : '#c4e6ff'}"/>`)}`; })}
  ${seq(8, (i) => rect(72, 120 + i * 17, 376, 17, i % 2 ? '#8a9ca8' : '#9bacb7', 2, 0))}${rect(72, 252, 376, 12, '#d89a18', 3, 0)}
  <!-- banner and round board -->
  ${path('M545 96 L890 104 L884 205 L866 192 L548 198Z', '#b8402c', 5)}${label(716, 168, 'YOUR TEAM', 52, '#f4efe2', 'text-anchor="middle" font-style="italic"')}
  ${rect(552, 232, 240, 150, '#e8e6dc', 6)}${label(672, 268, 'FEEDER LEAGUE', 23, '#1d2430', 'text-anchor="middle"')}${label(672, 316, 'ROUND 1', 42, '#a2482f', 'text-anchor="middle"')}
  <path d="M580 340h180M580 360h130" stroke="#5b6470" stroke-width="5" stroke-linecap="round"/><path d="M560 224 l36 24 M784 224 l-34 22" stroke="#a9adab" stroke-width="15"/>
  <!-- pegboard -->
  ${rect(930, 118, 300, 250, '#8a6a45', 6)}${seq(60, (i) => `<circle cx="${950 + (i % 10) * 29}" cy="${138 + Math.floor(i / 10) * 42}" r="3" fill="#4b3622"/>`)}
  ${seq(4, (i) => spanner(970 + i * 38, 150, 120 - i * 20))}
  ${path('M1128 160 h60 v24 h-22 v108 h-18 v-108 h-20z', '#b8402c')}${path('M1205 160 l-12 70 8 76 10 -74z', '#d89a18')}
  <circle cx="1008" cy="325" r="26" fill="none" stroke="${INK}" stroke-width="13"/><circle cx="1008" cy="325" r="26" fill="none" stroke="#d89a18" stroke-width="6"/>
  <!-- spare shelves -->
  ${rect(1270, 96, 16, 404, '#59636f')}${rect(1560, 96, 16, 404, '#59636f')}${[196, 300, 412].map((y) => rect(1262, y, 322, 14, '#7c8793')).join('')}
  ${emitter(1342, 196)}${emitter(1342, 168)}${emitter(1478, 196)}${teu(1300, 252)}${teu(1388, 252)}${teu(1476, 252)}${teu(1344, 202 + 154)}${teu(1460, 364)}
  ${rect(1294, 440, 120, 60, '#2f4a57')}${rect(1430, 452, 110, 48, '#a2482f')}
  <!-- floor -->
  <rect y="500" width="1600" height="400" fill="url(#floor)"/>${floor}
  ${[527, 574, 658, 800].map((y) => `<path d="M0 ${y}H1600" stroke="#14121f" stroke-opacity=".35" stroke-width="3"/>`).join('')}
  <rect y="492" width="1600" height="14" fill="#d89a18"/>${seq(40, (i) => `<path d="M${i * 42} 506 l14 -14 h20 l-14 14z" fill="${INK}"/>`)}
  <path class="sunpatch" d="M72 504 L448 504 L1010 840 L380 900Z" fill="url(#sunpatch)"/>
  <ellipse cx="610" cy="690" rx="420" ry="110" fill="url(#glow)" opacity=".25"/>
  <ellipse cx="920" cy="800" rx="90" ry="20" fill="#1c2027" opacity=".5"/>
  <!-- lamps -->
  ${[430, 1050].map((x) => `<g class="lamp" data-x="${x}"><path d="M${x} 0V52" stroke="${INK}" stroke-width="5"/><path d="M${x - 40} 78 L${x - 210} 600 L${x + 210} 600 L${x + 40} 78Z" fill="url(#glow)" opacity=".1"/>${path(`M${x - 46} 82 q4 -36 46 -36 q42 0 46 36z`, '#d89a18')}<ellipse cx="${x}" cy="83" rx="42" ry="8" fill="#fff1c4"/></g>`).join('')}
  </svg>`;
}

function foreground(mood: Mood) {
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" style="pointer-events:none">
  <path d="M0 852 C220 800 330 905 560 868 S760 842 830 920" fill="none" stroke="${INK}" stroke-width="16"/><path d="M0 852 C220 800 330 905 560 868 S760 842 830 920" fill="none" stroke="#d89a18" stroke-width="7"/>
  <g>${rect(30, 700, 250, 190, '#a93224', 6, 8)}${seq(3, (i) => `${rect(48, 722 + i * 52, 214, 40, '#c4402e', 4)}${rect(116, 735 + i * 52, 78, 10, '#cfd6de', 3, 5)}`)}${rect(20, 682, 270, 22, '#2a2f38', 5, 5)}
  ${path('M70 682 v-46 h46 v46z', '#e8e6dc')}<path d="M116 648 q26 2 0 24" fill="none" stroke="${INK}" stroke-width="7"/>${path('M150 682 l10 -20 90 -4 8 14 -10 10z', '#8d99a6')}</g>
  <ellipse cx="1330" cy="892" rx="190" ry="26" fill="#000" opacity=".35"/>
  <g class="person" transform="translate(1100 168)"><g class="breathe">${mechanicSvg(mood)}</g></g></svg>`;
}

export function workshopArt(host: HTMLElement) {
  const carSlot = host.querySelector<HTMLElement>('#shopcar')!;
  let mood: Mood = 'focused';
  const back = document.createElement('div'), front = document.createElement('div'), speech = document.createElement('p');
  back.innerHTML = backdrop(); front.innerHTML = foreground(mood); front.style.pointerEvents = 'none';
  host.insertBefore(back, carSlot); host.append(front);
  speech.className = 'note'; speech.setAttribute('aria-live', 'polite');
  const bar = document.getElementById('moods')!;
  const say = () => (speech.textContent = `Head mechanic: “${MOODS[mood].line}”`);
  bar.append('Head mechanic:');
  for (const m of Object.keys(MOODS) as Mood[]) {
    const b = document.createElement('button'); b.textContent = MOODS[m].label; b.setAttribute('aria-pressed', String(m === mood));
    b.onclick = () => { mood = m; front.innerHTML = foreground(mood); rig = null; bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); say(); };
    bar.append(b);
  }
  bar.after(speech); say();
  // third layer above the car and the mechanic: dust motes drifting in the sunbeam
  const dust = document.createElement('div'); dust.style.pointerEvents = 'none';
  const MOTES = 30, DX = 140, DY = 500, DW = 780, DH = 360;
  dust.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">${seq(MOTES, () => '<circle r="2" fill="#fff2c4" opacity="0"/>')}</svg>`; host.append(dust);
  const q = <T extends Element>(root: ParentNode, s: string) => [...root.querySelectorAll<T>(s)];
  const lamps = q<SVGGElement>(back, '.lamp'), clouds = q<SVGGElement>(back, '.cloud'), fly = back.querySelector<SVGGElement>('.fly')!, patch = back.querySelector<SVGPathElement>('.sunpatch')!, dots = q<SVGCircleElement>(dust, 'circle');
  let rig: { body: SVGGElement; head: SVGGElement; eyes: SVGGElement[]; pupils: SVGGElement[] } | null = null;
  const bind = () => (rig = { body: front.querySelector<SVGGElement>('.breathe')!, head: front.querySelector<SVGGElement>('.head')!, eyes: q<SVGGElement>(front, '.eye'), pupils: q<SVGGElement>(front, '.pupil') });
  return {
    /** Driven by the game clock, so pausing freezes the scene too. */
    update(t: number) {
      if (!rig) bind(); const r = rig!; if (!r.body) return;
      r.body.setAttribute('transform', `translate(0 ${(Math.sin(t * 1.7) * 3).toFixed(2)})`);
      const b = blink(t), g = glance(t);
      for (const e of r.eyes) e.style.transform = b > 0.02 ? `scaleY(${(1 - 0.92 * b).toFixed(3)})` : '';
      for (const p of r.pupils) p.style.transform = `translate(${(g * 6).toFixed(2)}px, ${(Math.abs(g) * 0.8).toFixed(2)}px)`;
      r.head.style.transform = `rotate(${headRoll(t).toFixed(2)}deg)`;
      lamps.forEach((l, i) => l.setAttribute('transform', `rotate(${lampSway(t, i * 2.1).toFixed(3)} ${l.dataset.x} 0)`));
      clouds.forEach((c) => { const x = 72 + (((Number(c.dataset.o) + t * Number(c.dataset.s)) % 540) + 540) % 540 - 80; c.setAttribute('transform', `translate(${x.toFixed(1)} ${c.dataset.y})`); });
      const p = flyby(t); fly.setAttribute('visibility', p < 0 ? 'hidden' : 'visible'); if (p >= 0) fly.setAttribute('transform', `translate(${(40 + p * 470).toFixed(1)} ${(306 - p * 22).toFixed(1)})`);
      const s = sun(t); patch.style.opacity = Math.min(1, Math.max(0, (s - 0.6) / 0.4)).toFixed(3);
      motes(t, MOTES, DW, DH).forEach((m, i) => { const d = dots[i]; d.setAttribute('cx', (DX + m.x).toFixed(1)); d.setAttribute('cy', (DY + m.y).toFixed(1)); d.setAttribute('r', m.r.toFixed(1)); d.setAttribute('opacity', (m.a * s * 0.85).toFixed(3)); });
    },
    /** 0.72..1: strength of the sun this moment, so the 3D key light can follow the painted sunbeam. */
    sun,
  };
}
