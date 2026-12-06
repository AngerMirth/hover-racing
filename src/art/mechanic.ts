import type { Activity } from './life.ts';

export type Mood = 'focused' | 'pleased' | 'unimpressed';

const INK = '#12151b';
const shape = (d: string, fill: string, sw = 5) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" opacity="${o}"/>`;
const line = (d: string, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** Colours that make one rig many individuals. */
export interface Look { skin: string; shade: string; suit: string; suitD: string; hi: string; hair: string; hairD: string; hairHi: string; iris: string }
/** The lead mechanic: the team owner's granddaughter. */
export const MECHANIC_LOOK: Look = { skin: '#b87a56', shade: '#975c40', suit: '#2f4a57', suitD: '#233944', hi: '#f2a900', hair: '#6a3224', hairD: '#47201a', hairHi: '#a8573a', iris: '#2f7d68' };

/** Big, round, bright eyes; the lid covers `lid` (0..1) of the eye from the top. */
function face(m: Mood, L: Look) {
  const Y = 182;
  const eye = (x: number, side: -1 | 1, lid: number) => {
    const sclera = `M${x - 25} ${Y} Q${x - 25} ${Y - 27} ${x} ${Y - 27} Q${x + 25} ${Y - 27} ${x + 25} ${Y} Q${x + 25} ${Y + 26} ${x} ${Y + 26} Q${x - 25} ${Y + 26} ${x - 25} ${Y}Z`;
    const cover = Y - 27 + lid * 52;
    return `<g class="eye" style="transform-origin:${x}px ${Y}px">${shape(sclera, '#fbf6ee', 3)}
      <g class="pupil"><circle cx="${x}" cy="${Y + 1}" r="17" fill="${L.iris}"/><path d="M${x - 17} ${Y + 1} a17 17 0 0 1 34 0 Q${x} ${Y - 7} ${x - 17} ${Y + 1}Z" fill="#1d4a3d" opacity=".55"/><circle cx="${x}" cy="${Y + 1}" r="8.5" fill="${INK}"/><circle cx="${x - 6}" cy="${Y - 7}" r="5.6" fill="#fff"/><circle cx="${x + 7}" cy="${Y + 8}" r="2.6" fill="#fff"/></g>
      ${lid > 0.02 ? `<path d="M${x - 28} ${Y - 34} H${x + 28} V${cover} Q${x} ${cover + 7} ${x - 28} ${cover}Z" fill="${L.skin}"/>${line(`M${x - 27} ${cover} Q${x} ${cover + 7} ${x + 27} ${cover}`, 6)}`
        : line(`M${x - 27} ${Y - 3} Q${x - 24} ${Y - 28} ${x} ${Y - 28} Q${x + 24} ${Y - 28} ${x + 27} ${Y - 3}`, 6)}
      ${line(`M${x + side * 26} ${Y - 8} l${side * 8} -5`, 4)}</g>`;
  };
  const blush = (o: number) => `${flat('M128 212 a18 10 0 1 0 36 0 a18 10 0 1 0 -36 0', '#e0705c', o)}${flat('M262 212 a18 10 0 1 0 36 0 a18 10 0 1 0 -36 0', '#e0705c', o)}`;
  if (m === 'pleased') return `${blush(0.62)}${line('M144 138 Q168 124 192 136', 5)}${line('M234 136 Q258 124 282 138', 5)}
    ${line('M142 188 Q168 160 194 188', 8)}${line('M232 188 Q258 160 284 188', 8)}
    ${shape('M192 230 Q213 262 234 230 Q213 240 192 230Z', '#5a1f22', 4)}${flat('M201 245 Q213 238 226 245 Q213 256 201 245Z', '#d9676a')}`;
  if (m === 'unimpressed') return `${blush(0.3)}${line('M140 148 L196 152', 6)}${line('M232 140 Q258 124 284 138', 6)}
    ${eye(168, -1, 0.46)}${eye(258, 1, 0.34)}${line('M198 242 Q213 237 228 243 Q236 246 242 252', 5)}`;
  return `${blush(0.38)}${line('M142 143 Q168 130 196 143', 6)}${line('M230 143 Q258 130 284 143', 6)}${eye(168, -1, 0.06)}${eye(258, 1, 0.06)}${line('M199 240 Q213 247 227 240', 5)}`;
}

// ---- arms: two-bone limbs from fixed shoulders. Only elbows and hands move, so the shoulder join stays hidden under the pad.
type P = [number, number];
const SH: Record<'L' | 'R', P> = { L: [100, 348], R: [326, 348] }, UP = 108, FORE = 106;
/** Where each hand goes in each activity, and which way the elbow points (a hint vector). L is the arm on the viewer's left. */
const ARM: Record<Activity, Record<'L' | 'R', { h: P; hint: P }>> = {
  crossed: { L: { h: [268, 440], hint: [0, 1] }, R: { h: [160, 456], hint: [0, 1] } },
  hips: { L: { h: [124, 502], hint: [-1, 0.1] }, R: { h: [302, 502], hint: [1, 0.1] } },
  tablet: { L: { h: [158, 490], hint: [-0.8, 0.6] }, R: { h: [274, 486], hint: [0.8, 0.6] } },
  tool: { L: { h: [124, 502], hint: [-1, 0.1] }, R: { h: [292, 412], hint: [0.5, 1] } },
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
const armParts = (n: 'L' | 'R', L: Look) => `<g class="arm arm-${n}"><path class="a-ink" fill="none" stroke="${INK}" stroke-width="47" stroke-linecap="round" stroke-linejoin="round"/><path class="a-suit" fill="none" stroke="${L.suit}" stroke-width="37" stroke-linecap="round" stroke-linejoin="round"/><path class="a-skin" fill="none" stroke="${L.skin}" stroke-width="27" stroke-linecap="round"/><path class="a-cuff" fill="none" stroke="${L.hi}" stroke-width="9" stroke-linecap="butt"/></g>`;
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
    // legs and torso
    shape('M118 520 L104 760 L198 760 L213 600 L228 760 L322 760 L308 515Z', suitD),
    shape('M112 322 Q82 346 84 430 L100 540 L326 540 L344 430 Q346 346 314 320 L262 292 L164 292Z', suit),
    flat('M262 296 L314 320 Q342 346 342 424 L326 536 L278 536 Q316 430 262 296Z', suitD),
    shape('M164 292 L213 390 L262 292 L244 276 L182 276Z', '#d9d2c3', 4),
    line('M213 390 L214 535', 4), line('M164 292 L190 410 L213 390 L240 412 L262 292', 5),
    shape('M262 352 h52 v30 h-52z', '#ece6d4', 3), line('M270 363 h36 M270 372 h24', 4, '#a2482f'),
    shape('M106 500 h214 l3 40 h-220z', '#171a20'), shape('M192 502 h42 v32 h-42z', '#9aa3ad', 4),
    // spanner and rag in the belt
    `<g class="belt-spanner">${shape('M286 470 l16 -44 q-14 -14 -2 -30 l7 17 16 4 6 -16 q16 14 0 32 l-14 48z', '#c3cbd4', 4)}</g>`,
    shape('M112 505 q-14 55 6 92 l22 -18 12 24 q14 -50 4 -98z', '#b8402c', 4),
    // neck, headset around the neck
    shape('M184 232 L184 296 Q213 320 244 296 L242 232Z', skin), flat('M186 250 Q214 290 241 248 L242 268 Q214 304 186 270Z', shade),
    line('M152 290 Q213 342 276 288', 15), line('M152 290 Q213 342 276 288', 7, '#59616d'),
    shape('M132 264 q28 -12 36 14 l6 26 q-24 20 -38 -2z', hi), shape('M294 262 q-28 -12 -36 14 l-6 26 q24 20 38 -2z', hi),
    // arms: sleeves first, then the things they hold, then the hands
    armParts('L', L), armParts('R', L),
    `<g class="tablet" visibility="hidden" opacity="0">${shape('M-66 -48 h132 q10 0 10 10 v76 q0 10 -10 10 h-132 q-10 0 -10 -10 v-76 q0 -10 10 -10z', '#2a2f38', 5)}${shape('M-58 -40 h116 v64 h-116z', '#0f3b3a', 3)}
      ${[0, 1, 2, 3].map((i) => `<rect class="tab-bar" x="-50" y="${-32 + i * 14}" width="70" height="7" rx="2" fill="${i === 0 ? '#f2a900' : '#14c4b8'}"/>`).join('')}<circle cx="46" cy="-32" r="4" fill="#e8412f"/></g>`,
    `<g class="spanner-hand" visibility="hidden" opacity="0"><g transform="translate(-6 14) scale(1.25)">${shape(SPANNER, '#c3cbd4', 4)}</g></g>`,
    handPart('L', L), handPart('R', L),
    // shoulder pads cover the arm joins
    shape('M76 356 Q72 318 108 310 L142 320 L136 368 Q106 388 80 378Z', hi, 4), shape('M350 356 Q354 318 318 310 L284 320 L290 368 Q320 388 346 378Z', hi, 4),
    line('M86 366 Q108 378 130 362', 3), line('M340 366 Q318 378 296 362', 3),
    // hair behind and below the head
    shape('M128 170 Q98 214 112 276 Q138 268 144 226Z', hair), shape('M298 170 Q328 214 314 276 Q288 268 282 226Z', hair),
    // head
    '<g class="head" style="transform-origin:213px 292px">',
    shape('M127 158 Q122 96 213 90 Q304 96 299 158 Q302 240 213 274 Q124 240 127 158Z', skin),
    flat('M262 104 Q300 126 298 170 Q296 238 222 272 Q276 220 270 150Z', shade, 0.6),
    shape('M131 176 q-22 -6 -17 18 q7 22 26 15z', skin), shape('M295 176 q22 -6 17 18 q-7 22 -26 15z', skin),
    shape('M118 197 a6 6 0 1 0 0.1 0', hi, 3),
    // nose, freckles and a smudge of grease
    line('M213 208 q5 5 11 0', 3.5), flat('M147 204 a2.3 2.3 0 1 0 .1 0M157 210 a2.3 2.3 0 1 0 .1 0M141 213 a2.3 2.3 0 1 0 .1 0M279 204 a2.3 2.3 0 1 0 .1 0M269 210 a2.3 2.3 0 1 0 .1 0M285 213 a2.3 2.3 0 1 0 .1 0', shade, 0.85),
    flat('M262 226 q12 -8 22 -1 q-6 9 -22 1z', '#2a2328', 0.45),
    (['focused', 'pleased', 'unimpressed'] as Mood[]).map((m) => `<g class="face face-${m}" visibility="${m === 'focused' ? 'visible' : 'hidden'}">${face(m, L)}</g>`).join(''),
    // hair: cap and fringe, loose locks, a bun with a red tie
    shape('M126 178 Q108 104 158 74 Q213 54 268 74 Q318 104 300 178 Q296 142 282 124 Q264 140 238 126 Q224 144 204 126 Q184 142 160 124 Q142 138 126 178Z', hair),
    flat('M168 86 Q210 68 254 86 Q214 80 178 100Z', hairHi, 0.7), line('M166 118 q10 -22 30 -34 M240 120 q14 -16 26 -30', 4, hairD),
    shape('M126 178 Q104 214 118 270 Q140 262 144 224 Q134 206 126 178Z', hair), shape('M300 178 Q322 214 308 270 Q286 262 282 224 Q292 206 300 178Z', hair),
    line('M122 236 q6 12 4 26 M304 236 q-6 12 -4 26', 3, hairD),
    shape('M178 52 a35 33 0 1 1 70 0 a35 33 0 1 1 -70 0', hair), flat('M190 36 Q214 20 238 38 Q214 32 196 48Z', hairHi, 0.7), line('M194 56 q20 12 42 0', 4, hairD),
    shape('M182 78 q31 14 62 0 l-3 12 q-28 10 -56 0z', '#b8402c', 3),
    // goggles pushed up on the hair
    line('M128 112 Q213 84 298 110', 12), shape('M150 84 q28 -14 52 -2 q4 30 -24 32 q-30 0 -28 -30z', '#8fe6ec'), shape('M224 82 q26 -12 52 2 q2 30 -28 30 q-28 -2 -24 -32z', '#8fe6ec'),
    line('M202 88 q11 -6 22 0', 7), line('M158 90 l16 -6 M234 88 l16 -3', 5, '#fff'),
    '</g>',
  ].join('');
}
