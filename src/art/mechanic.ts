import type { Activity } from './life.ts';

export type Mood = 'focused' | 'pleased' | 'unimpressed';

const INK = '#12151b';
const shape = (d: string, fill: string, sw = 5) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" opacity="${o}"/>`;
const line = (d: string, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Colours that make one rig many individuals. */
export interface Look { skin: string; shade: string; suit: string; suitD: string; hi: string; hair: string; hairD: string; hairHi: string; iris: string }
/** The lead mechanic: the team owner's granddaughter. */
export const MECHANIC_LOOK: Look = { skin: '#b87a56', shade: '#975c40', suit: '#2f4a57', suitD: '#233944', hi: '#f2a900', hair: '#241b22', hairD: '#4a3a46', hairHi: '#c9ced8', iris: '#2f5d50' };

/** The lead mechanic's face: almond eyes, a scar on the cheek; swapped per expression. */
function face(m: Mood, L: Look) {
  const eye = (x: number, lid: number, look = 0) =>
    `<g class="eye" style="transform-origin:${x}px 172px">${shape(`M${x - 21} 172 Q${x} ${150 + lid} ${x + 22} ${170} Q${x} 190 ${x - 21} 172Z`, '#fbf6ee', 3)}
     <g class="pupil"><circle cx="${x + look}" cy="${173 + lid * 0.25}" r="9" fill="${L.iris}"/><circle cx="${x + look}" cy="${173 + lid * 0.25}" r="4.5" fill="${INK}"/><circle cx="${x + look + 3}" cy="${170 + lid * 0.25}" r="2.4" fill="#fff"/></g>
     ${line(`M${x - 23} ${172} Q${x} ${149 + lid} ${x + 24} ${169}`, 6)}</g>`;
  if (m === 'pleased') return `${line('M146 143 Q170 128 194 140')}${line('M230 138 Q254 125 276 139')}
    ${line('M150 175 Q171 157 192 173', 7)}${line('M232 173 Q253 156 272 171', 7)}
    ${shape('M170 224 Q214 238 256 219 Q246 262 211 264 Q180 262 170 224Z', '#5a1f22', 4)}${flat('M176 227 Q214 239 249 223 L245 233 Q213 246 181 236Z', '#fff7ee')}${flat('M190 252 Q212 240 235 251 Q213 266 190 252Z', '#d9676a')}
    ${flat('M135 200 a16 9 0 1 0 32 0 a16 9 0 1 0 -32 0', '#e0705c', 0.45)}${flat('M258 197 a16 9 0 1 0 32 0 a16 9 0 1 0 -32 0', '#e0705c', 0.45)}`;
  if (m === 'unimpressed') return `${line('M144 151 L196 153', 7)}${line('M229 133 Q254 114 280 132', 7)}
    ${eye(171, 17, 7)}${eye(253, 9, 7)}${line('M149 164 L195 164', 5)}${line('M180 238 Q205 227 224 232 Q238 236 247 244', 6)}${line('M250 238 l6 10', 3)}`;
  return `${line('M145 141 Q170 139 196 151', 7)}${line('M228 149 Q253 135 280 139', 7)}${eye(171, 5)}${eye(253, 4)}${line('M185 234 Q213 240 241 231', 6)}`;
}

// ---- arms: two-bone limbs from fixed shoulders. Only elbows and hands move, so the shoulder join stays hidden under the pad.
type P = [number, number];
const SH: Record<'L' | 'R', P> = { L: [126, 346], R: [300, 346] }, UP = 108, FORE = 106;
/** Where each hand goes in each activity, and which way the elbow points (a hint vector). L is the arm on the viewer's left. */
const ARM: Record<Activity, Record<'L' | 'R', { h: P; hint: P }>> = {
  crossed: { L: { h: [252, 440], hint: [0, 1] }, R: { h: [174, 456], hint: [0, 1] } },
  hips: { L: { h: [138, 500], hint: [-1, 0.1] }, R: { h: [288, 500], hint: [1, 0.1] } },
  tablet: { L: { h: [168, 490], hint: [-0.8, 0.6] }, R: { h: [258, 486], hint: [0.8, 0.6] } },
  tool: { L: { h: [138, 500], hint: [-1, 0.1] }, R: { h: [276, 412], hint: [0.5, 1] } },
};
const ACTS: Activity[] = ['crossed', 'hips', 'tablet', 'tool'];

/** Elbow for a shoulder, a hand target and two bone lengths; the hand is pulled in if the target is out of reach. */
export function twoBone(s: P, h: P, a: number, b: number, hint: P): { e: P; h: P } {
  const dx = h[0] - s[0], dy = h[1] - s[1], d = Math.hypot(dx, dy) || 1, dd = Math.min(Math.max(d, Math.abs(a - b) + 2), a + b - 0.5), ux = dx / d, uy = dy / d;
  const x = (a * a - b * b + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(0, a * a - x * x));
  let px = -uy, py = ux; if (px * hint[0] + py * hint[1] < 0) { px = -px; py = -py; }
  return { e: [s[0] + ux * x + px * hh, s[1] + uy * x + py * hh], h: [s[0] + ux * dd, s[1] + uy * dd] };
}

const SPANNER = 'M0 0 l16 -44 q-14 -14 -2 -30 l7 17 16 4 6 -16 q16 14 0 32 l-14 48z';
const armParts = (n: 'L' | 'R', L: Look) => `<g class="arm arm-${n}"><path class="a-ink" fill="none" stroke="${INK}" stroke-width="43" stroke-linecap="round" stroke-linejoin="round"/><path class="a-suit" fill="none" stroke="${L.suit}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><path class="a-skin" fill="none" stroke="${L.skin}" stroke-width="25" stroke-linecap="round"/><path class="a-cuff" fill="none" stroke="${L.hi}" stroke-width="9" stroke-linecap="butt"/></g>`;
const handPart = (n: 'L' | 'R', L: Look) => `<g class="hand hand-${n}">${shape('M-17 0 a17 15 0 1 0 34 0 a17 15 0 1 0 -34 0', L.skin, 4)}</g>`;

/**
 * Binds the arm parts inside `root` and animates them: the arms ease between activities (nothing snaps), the tablet and spanner follow the hands.
 * Call `update` every frame with the current activity.
 */
export function armRig(root: Element) {
  const q = (s: string) => root.querySelector(s) as SVGElement;
  const arm = { L: { ink: q('.arm-L .a-ink'), suit: q('.arm-L .a-suit'), skin: q('.arm-L .a-skin'), cuff: q('.arm-L .a-cuff'), hand: q('.hand-L') }, R: { ink: q('.arm-R .a-ink'), suit: q('.arm-R .a-suit'), skin: q('.arm-R .a-skin'), cuff: q('.arm-R .a-cuff'), hand: q('.hand-R') } };
  const tablet = q('.tablet'), tabBars = [...root.querySelectorAll<SVGRectElement>('.tab-bar')], spanner = q('.spanner-hand'), belt = q('.belt-spanner');
  const w: Record<Activity, number> = { crossed: 1, hips: 0, tablet: 0, tool: 0 };
  const f = (n: number) => n.toFixed(1);
  return {
    /** `u`: seconds into the visit; `snap`: jump straight to the activity (no easing). */
    update(act: Activity, dt: number, u: number, snap = false) {
      let sum = 0; for (const k of ACTS) { w[k] = snap ? (k === act ? 1 : 0) : w[k] + ((k === act ? 1 : 0) - w[k]) * Math.min(1, dt * 4.2); sum += w[k]; }
      const n = (k: Activity) => w[k] / sum, hands = {} as Record<'L' | 'R', P>;
      for (const side of ['L', 'R'] as const) {
        let hx = 0, hy = 0, bx = 0, by = 0;
        for (const k of ACTS) { const p = ARM[k][side], c = n(k); hx += p.h[0] * c; hy += p.h[1] * c; bx += p.hint[0] * c; by += p.hint[1] * c; }
        if (side === 'R') { hy += Math.sin(u * 7) * 1.6 * n('tablet'); hx += Math.cos(u * 1.4) * 7 * n('tool'); hy += Math.sin(u * 1.4) * 6 * n('tool'); }
        if (side === 'L') hy += Math.sin(u * 5.3 + 1) * 1.4 * n('tablet');
        const { e, h } = twoBone(SH[side], [hx, hy], UP, FORE, [bx, by]), s = SH[side], mid: P = [e[0] + (h[0] - e[0]) * 0.5, e[1] + (h[1] - e[1]) * 0.5];
        const fx = h[0] - e[0], fy = h[1] - e[1], fl = Math.hypot(fx, fy) || 1, nx = (-fy / fl) * 19, ny = (fx / fl) * 19, a = arm[side];
        a.ink.setAttribute('d', `M${f(s[0])} ${f(s[1])} L${f(e[0])} ${f(e[1])} L${f(h[0])} ${f(h[1])}`); a.suit.setAttribute('d', `M${f(s[0])} ${f(s[1])} L${f(e[0])} ${f(e[1])} L${f(mid[0])} ${f(mid[1])}`);
        a.skin.setAttribute('d', `M${f(mid[0])} ${f(mid[1])} L${f(h[0])} ${f(h[1])}`); a.cuff.setAttribute('d', `M${f(mid[0] - nx)} ${f(mid[1] - ny)} L${f(mid[0] + nx)} ${f(mid[1] + ny)}`);
        a.hand.setAttribute('transform', `translate(${f(h[0])} ${f(h[1])})`); hands[side] = h;
      }
      const tw = n('tablet'), sp = n('tool');
      tablet.setAttribute('visibility', tw > 0.02 ? 'visible' : 'hidden'); tablet.setAttribute('opacity', Math.min(1, tw * 1.5).toFixed(2));
      if (tw > 0.02) {
        const ang = (Math.atan2(hands.R[1] - hands.L[1], hands.R[0] - hands.L[0]) * 180) / Math.PI;
        tablet.setAttribute('transform', `translate(${f((hands.L[0] + hands.R[0]) / 2)} ${f((hands.L[1] + hands.R[1]) / 2 - 44)}) rotate(${ang.toFixed(1)})`);
        tabBars.forEach((e, i) => e.setAttribute('width', (34 + 56 * (0.5 + 0.5 * Math.sin(u * (0.9 + i * 0.45) + i * 2.1))).toFixed(1)));
      }
      spanner.setAttribute('visibility', sp > 0.02 ? 'visible' : 'hidden'); spanner.setAttribute('opacity', Math.min(1, sp * 1.5).toFixed(2));
      if (sp > 0.02) spanner.setAttribute('transform', `translate(${f(hands.R[0])} ${f(hands.R[1])}) rotate(${((Math.sin(u * 2.2) * 26 + Math.sin(u * 5.3) * 7 + 8) * sp).toFixed(1)})`);
      belt.setAttribute('opacity', (1 - sp).toFixed(2));
    },
  };
}

/** Layered vector character: the body once, faces swapped by visibility, arms driven by `armRig`. */
export function mechanicSvg(L: Look = MECHANIC_LOOK) {
  const { skin, shade, suit, suitD, hi, hair, hairD, hairHi } = L;
  return [
    // legs and torso (slim)
    shape('M134 520 L122 760 L202 760 L213 600 L224 760 L304 760 L292 515Z', suitD),
    shape('M134 322 Q110 342 112 430 L124 540 L302 540 L314 430 Q316 342 292 320 L262 292 L164 292Z', suit),
    flat('M262 296 L292 322 Q314 342 314 424 L302 536 L270 536 Q300 430 262 296Z', suitD),
    shape('M164 292 L213 390 L262 292 L244 276 L182 276Z', '#d9d2c3', 4),
    line('M213 390 L214 535', 4), line('M164 292 L190 410 L213 390 L240 412 L262 292', 5),
    shape('M246 352 h42 v28 h-42z', '#ece6d4', 3), line('M253 362 h28 M253 371 h20', 4, '#a2482f'),
    shape('M120 500 h186 l3 40 h-192z', '#171a20'), shape('M194 502 h38 v32 h-38z', '#9aa3ad', 4),
    // spanner and rag in the belt
    `<g class="belt-spanner" transform="translate(-26 0)">${shape('M286 470 l16 -44 q-14 -14 -2 -30 l7 17 16 4 6 -16 q16 14 0 32 l-14 48z', '#c3cbd4', 4)}</g>`,
    `<g transform="translate(16 0)">${shape('M112 505 q-14 55 6 92 l22 -18 12 24 q14 -50 4 -98z', '#b8402c', 4)}</g>`,
    // arms: sleeves first, then the things they hold, then the hands
    armParts('L', L), armParts('R', L),
    `<g class="tablet" visibility="hidden" opacity="0">${shape('M-66 -48 h132 q10 0 10 10 v76 q0 10 -10 10 h-132 q-10 0 -10 -10 v-76 q0 -10 10 -10z', '#2a2f38', 5)}${shape('M-58 -40 h116 v64 h-116z', '#0f3b3a', 3)}
      ${[0, 1, 2, 3].map((i) => `<rect class="tab-bar" x="-50" y="${-32 + i * 14}" width="70" height="7" rx="2" fill="${i === 0 ? '#f2a900' : '#14c4b8'}"/>`).join('')}<circle cx="46" cy="-32" r="4" fill="#e8412f"/></g>`,
    `<g class="spanner-hand" visibility="hidden" opacity="0"><g transform="translate(-6 14) scale(1.25)">${shape(SPANNER, '#c3cbd4', 4)}</g></g>`,
    handPart('L', L), handPart('R', L),
    // shoulder pads cover the arm joins
    shape('M98 354 Q94 322 124 314 L154 322 L150 366 Q126 384 102 376Z', hi, 4), shape('M328 354 Q332 322 302 314 L272 322 L276 366 Q300 384 324 376Z', hi, 4),
    line('M106 364 Q126 374 146 360', 3), line('M320 364 Q300 374 280 360', 3),
    // head, neck and shoulder-length hair all turn together about the base of the neck
    '<g class="head" style="transform-origin:213px 292px">',
    shape('M130 150 Q106 200 114 276 Q118 314 152 316 L274 316 Q308 314 312 276 Q320 200 296 150Z', hair),
    line('M124 250 q-2 28 8 50 M302 250 q2 28 -8 50', 3, hairD),
    shape('M184 232 L184 296 Q213 320 244 296 L242 232Z', skin), flat('M186 250 Q214 290 241 248 L242 268 Q214 304 186 270Z', shade),
    line('M152 290 Q213 342 276 288', 15), line('M152 290 Q213 342 276 288', 7, '#59616d'),
    shape('M132 264 q28 -12 36 14 l6 26 q-24 20 -38 -2z', hi), shape('M294 262 q-28 -12 -36 14 l-6 26 q24 20 38 -2z', hi),
    shape('M130 140 Q128 88 213 84 Q298 88 296 150 L292 196 Q280 258 214 280 Q150 262 134 204Z', skin),
    flat('M262 100 Q296 122 292 196 Q282 250 226 276 Q278 226 270 150Z', shade, 0.75),
    shape('M132 170 q-24 -8 -18 22 q8 24 28 18z', skin), shape('M294 168 q24 -8 18 22 q-8 24 -26 18z', skin),
    line('M214 178 L206 207 Q213 215 226 209', 4),
    (['focused', 'pleased', 'unimpressed'] as Mood[]).map((m) => `<g class="face face-${m}" visibility="${m === 'focused' ? 'visible' : 'hidden'}">${face(m, L)}</g>`).join(''),
    line('M262 196 l16 20', 3, '#7c3f2b'),
    // hair on top with a silver streak, goggles pushed up
    shape('M128 168 Q104 96 150 66 Q170 28 226 44 Q286 36 300 88 Q322 118 297 168 Q288 118 260 106 Q214 132 158 112 Q136 130 128 168Z', hair),
    flat('M214 48 Q262 52 276 100 Q246 78 206 76Z', hairHi), line('M150 80 q30 -26 58 -20 M160 98 q36 -8 52 -24', 4, hairD),
    line('M130 108 Q214 74 298 106', 13), shape('M148 78 q28 -16 54 -2 q4 32 -25 34 q-30 2 -29 -32z', '#8fe6ec'), shape('M224 76 q28 -14 54 2 q0 34 -29 32 q-29 -2 -25 -34z', '#8fe6ec'),
    line('M200 82 q12 -8 26 0', 7), line('M158 84 l18 -7 M234 82 l18 -4', 5, '#fff'),
    shape('M118 197 a7 7 0 1 0 0.1 0', hi, 3),
    '</g>',
  ].join('');
}
