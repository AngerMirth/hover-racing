import { INK } from './tokens.ts';
import { activity, blink, evt, evtSlot, flicker, gesturePose, glance, hash, headRoll, idleGesture, lampSway, motes, pass, sun, type Activity, type Gaze, type Gesture } from './life.ts';
import { EVENTS, type EventKind, type Visit, eventAccum, eventProgress, makeVisit } from './director.ts';
import { bot, birds, bucket, cat, clockFace, coil, crate, note, worker } from './props.ts';
import { type Mood, mechanicSvg } from './mechanic.ts';

const rect = (x: number, y: number, w: number, h: number, f: string, sw = 4, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${INK}" stroke-width="${sw}"/>`;
const path = (d: string, f: string, sw = 4) => `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const label = (x: number, y: number, t: string, size: number, f: string, extra = '') => `<text x="${x}" y="${y}" fill="${f}" font-family="'Chakra Petch','Arial Narrow',sans-serif" font-weight="700" font-size="${size}" ${extra}>${t}</text>`;

const spannerD = (x: number, y: number, len: number) => `M${x - 5} ${y + 16} L${x - 5} ${y + len} a10 10 0 1 0 10 0 L${x + 5} ${y + 16} q14 -8 6 -24 l-6 12 -10 0 -6 -12 q-8 16 6 24z`;
const spanner = (x: number, y: number, len: number) => `<g class="spanner" data-px="${x}" data-py="${y - 8}">${path(spannerD(x, y, len), '#aeb8c4', 3)}</g>`;
const spannerGhost = (x: number, y: number, len: number) => `<path d="${spannerD(x, y, len)}" fill="none" stroke="${INK}" stroke-opacity=".4" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round"/>`;
const emitter = (x: number, y: number) => `${path(`M${x - 44} ${y} v-14 a44 12 0 0 1 88 0 v14 a44 12 0 0 1 -88 0z`, '#22262e', 3)}<ellipse cx="${x}" cy="${y - 15}" rx="26" ry="7" fill="#aab4c0" stroke="${INK}" stroke-width="3"/><path d="M${x - 40} ${y + 1} a40 10 0 0 0 80 0" fill="none" stroke="#f2a900" stroke-width="4"/>`;
const teu = (x: number, y: number) => `${rect(x, y, 78, 48, '#d3d0c3', 3, 5)}${seq(6, (i) => `<path d="M${x + 12 + i * 11} ${y + 10}v28" stroke="#4a4f57" stroke-width="4"/>`)}${rect(x + 18, y - 8, 42, 9, '#2a2e36', 3, 4)}<rect x="${x + 3}" y="${y + 40}" width="72" height="5" fill="#12c2b4"/>`;
const cloudShape = `<ellipse cx="0" cy="0" rx="46" ry="12" fill="#fff6e4" opacity=".9"/><ellipse cx="-22" cy="-8" rx="26" ry="10" fill="#fff6e4" opacity=".9"/><ellipse cx="20" cy="-9" rx="28" ry="11" fill="#fff6e4" opacity=".9"/>`;
const EMITTERS: [number, number][] = [[1342, 196], [1342, 168], [1478, 196]];
const TEUS: [number, number][] = [[1300, 252], [1388, 252], [1476, 252], [1344, 356], [1460, 364]];
const CABLES = ['M0 852 C220 800 330 905 560 868 S760 842 830 920', 'M0 880 C200 830 380 880 520 850 S720 880 800 910', 'M0 836 C260 880 300 820 520 856 S700 900 760 915'];
const FLY_COLOURS = ['#e8412f', '#2f6fe0', '#14c4b8', '#ffc23d', '#c04fb2', '#7be0b8'];

function backdrop(v: Visit) {
  const floor = seq(19, (i) => { const x = 800 + (i - 9) * 190; return `<path d="M${800 + (x - 800) * 0.298} 500 L${800 + (x - 800) * 1.2} 1015" stroke="#14121f" stroke-opacity=".35" stroke-width="3"/>`; });
  const lamps = [430, 1050].map((x) => `<g class="lamp" data-x="${x}"><path d="M${x} 0V52" stroke="${INK}" stroke-width="5"/><path class="cone" d="M${x - 40} 78 L${x - 210} 600 L${x + 210} 600 L${x + 40} 78Z" fill="url(#glow)" opacity=".1"/>${path(`M${x - 46} 82 q4 -36 46 -36 q42 0 46 36z`, '#d89a18')}<ellipse class="bulb" cx="${x}" cy="83" rx="42" ry="8" fill="#fff1c4"/></g>`).join('');
  const hour = new Date().getHours(), minute = new Date().getMinutes();
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A small, worn race team workshop in golden afternoon light">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a5f6e"/><stop offset="1" stop-color="#6f9aa2"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b9488"/><stop offset="1" stop-color="#c9bfae"/></linearGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d9cf0"/><stop offset="0.7" stop-color="#ffd7a0"/><stop offset="1" stop-color="#ffb870"/></linearGradient>
    <linearGradient id="sunpatch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".62"/><stop offset="1" stop-color="#ffe3a0" stop-opacity="0"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".55"/><stop offset="1" stop-color="#ffdf9a" stop-opacity="0"/></radialGradient>
    <clipPath id="doorclip"><rect x="72" y="116" width="376" height="380"/></clipPath>
  </defs>
  <rect width="1600" height="500" fill="url(#wall)"/>
  ${seq(17, (i) => `<path d="M${i * 100} 0V500" stroke="#2c4752" stroke-width="3"/><path d="M${i * 100 + 5} 0V500" stroke="#8fb4b8" stroke-width="2" opacity=".5"/>`)}
  <!-- roller door onto the afternoon -->
  ${rect(60, 108, 400, 392, '#14121f', 8)}
  <rect x="72" y="116" width="376" height="380" fill="url(#sky)"/>
  <g clip-path="url(#doorclip)">
    ${v.clouds.map((c) => `<g class="cloud" data-o="${c.o}" data-y="${c.y}" data-s="${c.s.toFixed(1)}">${cloudShape}</g>`).join('')}
    ${birds(4)}
    <g class="fly" visibility="hidden"><path class="fly-body" d="M0 0 l30 -3 l12 3 l-12 4 l-30 -1z" fill="#e8412f" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-4 1 h-30" stroke="#fff" stroke-width="2.5" opacity=".75"/></g>
    ${seq(11, (i) => { const x = 74 + i * 34, h = 50 + ((i * 53) % 110); return `<rect x="${x}" y="${496 - h}" width="31" height="${h}" fill="#6d5c96"/>${seq(4, (k) => `<rect x="${x + 6 + (k % 2) * 13}" y="${506 - h + Math.floor(k / 2) * 18}" width="6" height="8" fill="${(i + k) % 3 ? '#ffeab8' : '#c4e6ff'}"/>`)}`; })}
    ${worker()}
    <g class="slats">${seq(12, (i) => rect(72, 52 + i * 17, 376, 17, i % 2 ? '#8a9ca8' : '#9bacb7', 2, 0))}${rect(72, 252, 376, 12, '#d89a18', 3, 0)}</g>
  </g>
  <!-- banner and round board -->
  <g class="banner">${path('M545 96 L890 104 L884 205 L866 192 L548 198Z', '#b8402c', 5)}${label(716, 168, 'YOUR TEAM', 52, '#f4efe2', 'text-anchor="middle" font-style="italic"')}</g>
  ${rect(552, 232, 240, 150, '#e8e6dc', 6)}${label(672, 268, 'FEEDER LEAGUE', 23, '#1d2430', 'text-anchor="middle"')}${label(672, 316, 'ROUND 1', 42, '#a2482f', 'text-anchor="middle"')}
  <path d="M580 340h180M580 360h130" stroke="#5b6470" stroke-width="5" stroke-linecap="round"/><path d="M560 224 l36 24 M784 224 l-34 22" stroke="#a9adab" stroke-width="15"/>
  ${v.clock ? clockFace(1236, 62, hour, minute) : ''}
  <!-- pegboard: the shadow board shows where a spanner is missing -->
  ${rect(930, 118, 300, 250, '#8a6a45', 6)}${seq(60, (i) => `<circle cx="${950 + (i % 10) * 29}" cy="${138 + Math.floor(i / 10) * 42}" r="3" fill="#4b3622"/>`)}
  ${seq(4, (i) => (v.spanners[i] ? spanner(970 + i * 38, 150, 120 - i * 20) : spannerGhost(970 + i * 38, 150, 120 - i * 20))).replace(/\n/g, '')}
  ${path('M1128 160 h60 v24 h-22 v108 h-18 v-108 h-20z', '#b8402c')}${path('M1205 160 l-12 70 8 76 10 -74z', '#d89a18')}
  <circle cx="1008" cy="325" r="26" fill="none" stroke="${INK}" stroke-width="13"/><circle cx="1008" cy="325" r="26" fill="none" stroke="#d89a18" stroke-width="6"/>
  ${v.note ? `<g class="note" data-x="${v.note.x}" data-y="${v.note.y}" data-r="${v.note.r.toFixed(1)}" transform="translate(${v.note.x} ${v.note.y}) rotate(${v.note.r.toFixed(1)})">${note(v.note.c)}</g>` : ''}
  <!-- spare shelves -->
  ${rect(1270, 96, 16, 404, '#59636f')}${rect(1560, 96, 16, 404, '#59636f')}${[196, 300, 412].map((y) => rect(1262, y, 322, 14, '#7c8793')).join('')}
  ${EMITTERS.slice(0, v.emitters).map(([x, y]) => emitter(x, y)).join('')}${TEUS.filter((_, i) => v.teus[i]).map(([x, y]) => teu(x, y)).join('')}
  ${rect(1294, 440, 120, 60, '#2f4a57')}${rect(1430, 452, 110, 48, '#a2482f')}
  ${v.cat ? cat(1485, 452) : ''}
  <!-- floor -->
  <rect y="500" width="1600" height="400" fill="url(#floor)"/>${floor}
  ${[527, 574, 658, 800].map((y) => `<path d="M0 ${y}H1600" stroke="#14121f" stroke-opacity=".35" stroke-width="3"/>`).join('')}
  <rect y="492" width="1600" height="14" fill="#d89a18"/>${seq(40, (i) => `<path d="M${i * 42} 506 l14 -14 h20 l-14 14z" fill="${INK}"/>`)}
  <path class="sunpatch" d="M72 504 L448 504 L1010 840 L380 900Z" fill="url(#sunpatch)"/>
  <ellipse cx="610" cy="690" rx="420" ry="110" fill="url(#glow)" opacity=".25"/>
  <ellipse cx="920" cy="800" rx="90" ry="20" fill="#1c2027" opacity=".5"/>
  ${v.floor === 'bucket' ? bucket(v.floorX, 596) : v.floor === 'crate' ? crate(v.floorX, 600) : v.floor === 'coil' ? coil(v.floorX, 600) : ''}
  ${bot()}
  <!-- lamps -->
  ${lamps}
  </svg>`;
}

function foreground(v: Visit) {
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" style="pointer-events:none">
  <path d="${CABLES[v.cable]}" fill="none" stroke="${INK}" stroke-width="16"/><path d="${CABLES[v.cable]}" fill="none" stroke="#d89a18" stroke-width="7"/>
  <g>${rect(30, 700, 250, 190, '#a93224', 6, 8)}
  <rect class="drawer-int" x="52" y="774" width="206" height="0" fill="${INK}"/>
  ${seq(3, (i) => `<g class="${i === 1 ? 'drawer' : ''}">${rect(48, 722 + i * 52, 214, 40, '#c4402e', 4)}${rect(116, 735 + i * 52, 78, 10, '#cfd6de', 3, 5)}</g>`)}${rect(20, 682, 270, 22, '#2a2f38', 5, 5)}
  ${v.mug ? `${path('M70 682 v-46 h46 v46z', '#e8e6dc')}<path d="M116 648 q26 2 0 24" fill="none" stroke="${INK}" stroke-width="7"/>${[0, 1, 2].map(() => `<path class="steam" d="M0 0 q-7 -9 0 -17 q7 -8 0 -16" fill="none" stroke="#fff6e4" stroke-width="5" stroke-linecap="round" opacity="0"/>`).join('')}` : ''}
  ${path('M150 682 l10 -20 90 -4 8 14 -10 10z', '#2a2f38')}<path d="M164 676 l8 -13 74 -3 6 10 -8 7z" fill="#0f3b3a"/>${seq(5, (i) => `<rect class="tbar" x="${172 + i * 14}" y="676" width="7" height="8" fill="#14c4b8" data-x="${172 + i * 14}"/>`)}</g>
  <ellipse cx="1330" cy="892" rx="190" ry="26" fill="#000" opacity=".35"/>
  <g class="person" transform="translate(${1100 + v.personX} 168)"><g class="breathe">${mechanicSvg()}</g></g></svg>`;
}

type Rig = { person: SVGGElement; body: SVGGElement; head: SVGGElement; eyes: SVGGElement[]; pupils: SVGGElement[]; faces: Record<Mood, SVGGElement>; poses: Record<Activity, SVGGElement>; beltSpanner: SVGGElement; tabBars: SVGRectElement[]; fore: SVGGElement; spin: SVGGElement };

/** Things in the scene the mechanic can look at (x: -1 toward the car and the door, +1 toward the shelves; y: -1 up). */
export const LOOKS = { car: { x: -1, y: 0.2 }, viewer: { x: 0.12, y: 0 }, door: { x: -1, y: -0.35 }, cat: { x: 1, y: 0.4 }, lamp: { x: -0.55, y: -1 }, floor: { x: -0.4, y: 0.9 }, tablet: { x: -0.1, y: 0.85 }, tool: { x: 0.55, y: -0.4 } } satisfies Record<string, Gaze>;
export type LookTarget = keyof typeof LOOKS;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const tdirOf = (slot: number) => hash(slot + 90) < 0.5;

export function workshopArt(host: HTMLElement) {
  const carSlot = host.querySelector<HTMLElement>('#shopcar')!;
  let mood: Mood = 'focused', v: Visit = makeVisit(1), t0 = 0, lastT = 0, aside = 0, asideTarget = 0, forced: { name: Gesture; t: number } | null = null, openness = 1;
  let reduced = false, seed = 1, stance: Activity = 'crossed', gz: Gaze = { x: 0, y: 0 }, look: { to: LookTarget; until: number } | null = null, focusF = 0, focusTo = 0, focusApplied = -1;
  const dim = document.createElement('div');
  const back = document.createElement('div'), front = document.createElement('div'), dust = document.createElement('div');
  back.className = front.className = dust.className = 'layer'; front.style.pointerEvents = dust.style.pointerEvents = 'none';
  host.insertBefore(back, carSlot); host.append(front); dim.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse 42% 60% at 80% 46%,rgba(36,28,70,0) 45%,rgba(20,14,40,.62) 100%),rgba(46,34,90,.22)'; host.insertBefore(dim, front);
  const MOTES = 30, DX = 140, DY = 500, DW = 780, DH = 360;
  dust.innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">${seq(MOTES, () => '<circle r="2" fill="#fff2c4" opacity="0"/>')}</svg>`; host.append(dust);
  const q = <T extends Element>(root: ParentNode, s: string) => [...root.querySelectorAll<T>(s)];
  const one = <T extends Element>(root: ParentNode, s: string) => root.querySelector<T>(s);
  const dots = q<SVGCircleElement>(dust, 'circle');

  type Back = ReturnType<typeof bindBack>;
  function bindBack() {
    return {
      lamps: q<SVGGElement>(back, '.lamp'), clouds: q<SVGGElement>(back, '.cloud'), fly: one<SVGGElement>(back, '.fly')!, flyBody: one<SVGPathElement>(back, '.fly-body')!, patch: one<SVGPathElement>(back, '.sunpatch')!,
      slats: one<SVGGElement>(back, '.slats')!, worker: one<SVGGElement>(back, '.worker')!, wk: one<SVGGElement>(back, '.wk')!, birds: one<SVGGElement>(back, '.birds')!, bird: q<SVGPathElement>(back, '.bird'), bot: one<SVGGElement>(back, '.bot')!, led: one<SVGCircleElement>(back, '.led')!,
      banner: one<SVGGElement>(back, '.banner')!, spanners: q<SVGGElement>(back, '.spanner'), note: one<SVGGElement>(back, '.note'), clockS: one<SVGLineElement>(back, '.ck-s'),
      tail: one<SVGGElement>(back, '.cat-tail'), ear: one<SVGGElement>(back, '.cat-ear'), shut: one<SVGGElement>(back, '.cat-shut'), open: one<SVGGElement>(back, '.cat-open'), catHead: one<SVGGElement>(back, '.cat-head'),
    };
  }
  function bindFront() {
    const g = (s: string) => one<SVGGElement>(front, s)!;
    return { rig: { person: g('.person'), body: g('.breathe'), head: g('.head'), eyes: q<SVGGElement>(front, '.eye'), pupils: q<SVGGElement>(front, '.pupil'), faces: { focused: g('.face-focused'), pleased: g('.face-pleased'), unimpressed: g('.face-unimpressed') }, poses: { crossed: g('.pose-crossed'), hips: g('.pose-hips'), tablet: g('.pose-tablet'), tool: g('.pose-tool') }, beltSpanner: g('.belt-spanner'), tabBars: q<SVGRectElement>(front, '.tab-bar'), fore: g('.fore'), spin: g('.spin') } as Rig, drawer: one<SVGGElement>(front, '.drawer')!, drawerInt: one<SVGRectElement>(front, '.drawer-int')!, steam: q<SVGPathElement>(front, '.steam'), bars: q<SVGRectElement>(front, '.tbar') };
  }
  let B: Back, F: ReturnType<typeof bindFront>;
  const rot = (e: Element | null, a: number) => e?.setAttribute('transform', `rotate(${a.toFixed(2)} ${(e as SVGElement).dataset.px} ${(e as SVGElement).dataset.py})`);

  const vis = (e: Element, on: boolean) => e.setAttribute('visibility', on ? 'visible' : 'hidden');
  function showMood() { for (const m of Object.keys(F.rig.faces) as Mood[]) vis(F.rig.faces[m], m === mood); }
  function showPose(p: Activity) { stance = p; for (const k of Object.keys(F.rig.poses) as Activity[]) vis(F.rig.poses[k], k === p); vis(F.rig.beltSpanner, p !== 'tool'); }
  function applyFocus() {
    const S = 1 + 0.17 * focusF, tr = `translate(${(-2.5 * focusF).toFixed(2)}%, ${(2 * focusF).toFixed(2)}%) scale(${S.toFixed(4)})`; focusApplied = focusF;
    for (const e of [back, carSlot, front, dust]) { e.style.transformOrigin = '82% 42%'; e.style.transform = focusF < 0.001 ? '' : tr; }
    dim.style.opacity = focusF.toFixed(3); host.classList.toggle('focus', focusF > 0.05);
  }
  function newVisit(s: number, t: number) {
    v = makeVisit(s); t0 = t; lastT = t; forced = null; look = null; seed = (v.seed % 997) + 1; stance = 'crossed';
    back.innerHTML = backdrop(v); front.innerHTML = foreground(v); B = bindBack(); F = bindFront(); showMood();
  }
  newVisit((Math.random() * 1e9) | 0, 0);

  const A = (k: EventKind, u: number) => (reduced ? -1 : eventProgress(v, k, u));
  const env = (p: number) => (p < 0 ? 0 : Math.sin(Math.PI * p));

  return {
    /** Driven by the game clock, so pausing freezes the scene too. */
    update(t: number) {
      const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t; const u = t - t0, r = F.rig; if (!r.body) return;
      aside += (asideTarget - aside) * Math.min(1, dt * 4); focusF += (focusTo - focusF) * Math.min(1, dt * 3.5); if (Math.abs(focusF - focusTo) < 0.002) focusF = focusTo; if (focusF !== focusApplied) applyFocus();
      const tt = reduced ? 0 : t; // motion that is not an event: frozen when the viewer asks for reduced motion
      // ---- events of this visit
      const gp = A('gust', u), g = env(gp), gustShift = reduced ? 0 : eventAccum(v, 'gust', u) * 70;
      const fp = A('flicker', u), fl = fp >= 0 ? flicker(fp) : 1, wp = A('worker', u), tp = A('tidybot', u), awake = !!B.tail && evt(u, 17, 2.2, 8) >= 0;
      const dp = A('door', u), dslot = evtSlot(u, EVENTS.door.period), doorDy = v.door + (dp >= 0 ? (hash(dslot + 9) < 0.5 ? -1 : 1) * 45 * Math.min(1, Math.sin(Math.PI * dp) * 1.6) : 0);
      openness = Math.min(1, Math.max(0.45, 1 - (doorDy + 10) / 220));
      B.slats.setAttribute('transform', `translate(0 ${doorDy.toFixed(1)})`);
      // ---- mechanic
      const gest = !reduced && forced && t - forced.t < 1.8 ? { name: forced.name, p: (t - forced.t) / 1.8 } : (forced = null, reduced ? null : idleGesture(u, seed)), gp2 = gest ? gesturePose(gest.name, gest.p) : { dx: 0, dy: 0, head: 0, headDy: 0, lookY: 0 };
      // what the hands are doing (changed by swapping part sets), and where the eyes are pointed: a look asked for > something happening in the room > the activity > an idle glance
      const act = reduced ? { name: 'crossed' as Activity, p: 0 } : activity(u, seed); if (act.name !== stance) showPose(act.name);
      let tgt: Gaze = { x: glance(t, seed), y: Math.abs(glance(t, seed)) * 0.25 };
      const ws2 = evtSlot(u, EVENTS.worker.period), ts2 = evtSlot(u, EVENTS.tidybot.period);
      if (act.name === 'tablet') tgt = LOOKS.tablet; else if (act.name === 'tool') tgt = LOOKS.tool;
      if (awake && hash(Math.floor(u / 17) + 300) < 0.6) tgt = LOOKS.cat;
      if (tp >= 0 && hash(ts2 + 92) < 0.5) { const bx = tp < 0.45 ? tp / 0.9 : tp > 0.55 ? (tp - 0.1) / 0.9 : 0.5; tgt = { x: clamp(((tdirOf(ts2) ? -60 + bx * 1720 : 1660 - bx * 1720) - 1313) / 700, -1, 1), y: 0.8 }; }
      if (wp >= 0.08 && wp <= 0.92 && hash(ws2 + 72) < 0.7) tgt = LOOKS.door;
      if (fp >= 0 && fp < 0.9) tgt = LOOKS.lamp;
      if (look && t < look.until) tgt = LOOKS[look.to]; else look = null;
      const k = Math.min(1, dt * (look ? 9 : 6)); gz = { x: gz.x + (tgt.x - gz.x) * k, y: gz.y + (tgt.y - gz.y) * k };
      r.person.setAttribute('transform', `translate(${(1100 + v.personX - aside * 175).toFixed(1)} 168)`);
      r.body.setAttribute('transform', `translate(${gp2.dx.toFixed(2)} ${(Math.sin(tt * 1.7) * 3 + gp2.dy).toFixed(2)})`);
      const b = blink(t, seed);
      for (const e of r.eyes) e.style.transform = b > 0.02 ? `scaleY(${(1 - 0.92 * b).toFixed(3)})` : '';
      for (const p of r.pupils) p.style.transform = `translate(${(gz.x * 6).toFixed(2)}px, ${(gz.y * 4 + gp2.lookY).toFixed(2)}px)`;
      r.head.style.transform = `translateY(${(gp2.headDy + gz.y * 3).toFixed(2)}px) rotate(${(headRoll(tt, seed) - glance(tt, seed) * 3.2 + gz.x * 3.2 + gp2.head).toFixed(2)}deg)`;
      if (act.name === 'tablet') r.tabBars.forEach((e, i) => e.setAttribute('width', (34 + 56 * (0.5 + 0.5 * Math.sin(u * (0.9 + i * 0.45) + i * 2.1))).toFixed(1)));
      if (act.name === 'tool') { const e = Math.min(1, act.p * 8, (1 - act.p) * 8); r.fore.style.transform = `rotate(${(Math.sin(u * 1.4) * 5 * e).toFixed(2)}deg)`; r.spin.style.transform = `rotate(${((Math.sin(u * 2.2) * 26 + Math.sin(u * 5.3) * 7) * e).toFixed(2)}deg)`; }
      // ---- lamps, banner, clouds, hanging things
      B.lamps.forEach((l, i) => {
        l.setAttribute('transform', `rotate(${((reduced ? 0.25 : 1) * lampSway(t, i * 2.1) + g * 2.4 * Math.sin(t * 5 + i)).toFixed(3)} ${l.dataset.x} 0)`);
        const f = i === v.flickerLamp ? fl : 1; (l.querySelector('.bulb') as SVGElement).style.opacity = (0.3 + 0.7 * f).toFixed(2); (l.querySelector('.cone') as SVGElement).style.opacity = (0.1 * f).toFixed(3);
      });
      B.banner.setAttribute('transform', `rotate(${((reduced ? 0 : Math.sin(t * 1.3) * 0.3) + g * 1.3 * Math.sin(t * 4)).toFixed(3)} 545 96)`);
      B.clouds.forEach((c) => { const x = 72 + (((Number(c.dataset.o) + tt * Number(c.dataset.s) + gustShift) % 540) + 540) % 540 - 80; c.setAttribute('transform', `translate(${x.toFixed(1)} ${c.dataset.y})`); });
      B.spanners.forEach((s, i) => rot(s, g * 4 * Math.sin(u * 5 + i)));
      if (B.note) B.note.setAttribute('transform', `translate(${B.note.dataset.x} ${B.note.dataset.y}) rotate(${(Number(B.note.dataset.r) + g * 14 * Math.sin(u * 9)).toFixed(2)})`);
      if (B.clockS) { const f = t % 1; B.clockS.setAttribute('transform', `rotate(${((Math.floor(t) + Math.min(1, f * 6)) * 6).toFixed(1)})`); }
      // ---- outside the door: hover traffic, crew, birds
      const hp = reduced ? { k: 0, p: -1 } : pass(u, v.flyEvery, 4.5), left = hash(hp.k + 60) < 0.5;
      B.fly.setAttribute('visibility', hp.p < 0 ? 'hidden' : 'visible');
      if (hp.p >= 0) { B.flyBody.setAttribute('fill', FLY_COLOURS[Math.floor(hash(hp.k + 61) * FLY_COLOURS.length)]); const x = left ? 460 - hp.p * 470 : 40 + hp.p * 470, y = 300 + hash(hp.k + 62) * 40 - hp.p * 22; B.fly.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${left ? -1 : 1} 1)`); }
      const ws = evtSlot(u, EVENTS.worker.period);
      B.worker.setAttribute('visibility', wp < 0 ? 'hidden' : 'visible');
      if (wp >= 0) {
        const dir = hash(ws + 70) < 0.5, carry = Math.floor(hash(ws + 71) * 3), x = dir ? 40 + wp * 436 : 480 - wp * 436, sw = Math.sin(u * 9) * 26;
        B.worker.setAttribute('transform', `translate(${x.toFixed(1)} 494) scale(${dir ? 1 : -1} 1)`);
        for (const e of q<SVGGElement>(B.worker, '.wl,.ar')) rot(e, sw); for (const e of q<SVGGElement>(B.worker, '.wr,.al')) rot(e, -sw);
        one<SVGGElement>(B.worker, '.c-box')!.setAttribute('visibility', carry === 1 ? 'visible' : 'hidden'); one<SVGGElement>(B.worker, '.c-tyre')!.setAttribute('visibility', carry === 2 ? 'visible' : 'hidden');
      }
      const bp = A('birds', u), bs = evtSlot(u, EVENTS.birds.period), bdir = hash(bs + 80) < 0.5;
      B.birds.setAttribute('visibility', bp < 0 ? 'hidden' : 'visible');
      if (bp >= 0) B.bird.forEach((e, i) => { const x = (bdir ? 40 + bp * 436 : 480 - bp * 436) + (bdir ? -1 : 1) * i * 20, y = 190 + hash(bs + 81) * 60 - bp * 30 + (i % 2) * 16 - i * 5; e.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1 ${(0.15 + 0.85 * (0.5 + 0.5 * Math.sin(u * 16 + i * 1.7))).toFixed(2)})`); });
      // ---- floor and chest
      const ts = evtSlot(u, EVENTS.tidybot.period), tdir = hash(ts + 90) < 0.5;
      B.bot.setAttribute('visibility', tp < 0 ? 'hidden' : 'visible');
      if (tp >= 0) { const qn = tp < 0.45 ? tp / 0.9 : tp > 0.55 ? (tp - 0.1) / 0.9 : 0.5, x = tdir ? -60 + qn * 1720 : 1660 - qn * 1720; B.bot.setAttribute('transform', `translate(${x.toFixed(1)} ${(556 + Math.sin(u * 20) * 0.6).toFixed(1)}) scale(${tdir ? 1 : -1} 1)`); B.led.setAttribute('opacity', Math.sin(u * 8) > 0 ? '1' : '0.25'); }
      const wd = A('drawer', u), o = Math.min(1, env(wd) * 2.2);
      F.drawer.setAttribute('transform', `translate(0 ${(22 * o).toFixed(1)})`); F.drawerInt.setAttribute('height', (22 * o).toFixed(1));
      F.steam.forEach((s, i) => { const ph = (tt * 0.33 + i / 3) % 1; s.setAttribute('transform', `translate(${(93 + Math.sin(tt * 2 + i * 2) * 3).toFixed(1)} ${(634 - ph * 30).toFixed(1)})`); s.setAttribute('opacity', (Math.sin(Math.PI * ph) * 0.65).toFixed(2)); });
      F.bars.forEach((e, i) => { const h = 3 + 9 * (0.5 + 0.5 * Math.sin(t * (1.3 + i * 0.4) + i * 2)); e.setAttribute('height', h.toFixed(1)); e.setAttribute('y', (684 - h).toFixed(1)); });
      // ---- the cat
      if (B.tail) {
        const slot = Math.floor(u / 5.3), ep = evt(u, 5.3, 0.35, 9);
        rot(B.tail, Math.sin(u * 1.3) * 7 + Math.sin(u * 3.1) * 2.5);
        const twitch = ep >= 0 && hash(slot + 123) < 0.5 ? -16 * Math.sin(Math.PI * ep) : 0; rot(B.ear, twitch);
        B.shut!.setAttribute('visibility', awake ? 'hidden' : 'visible'); B.open!.setAttribute('visibility', awake ? 'visible' : 'hidden');
        B.catHead!.setAttribute('transform', `translate(0 ${(Math.sin(u * 1.6) * 0.8).toFixed(2)})`);
      }
      // ---- sunbeam and dust
      const s = sun(t) * (0.92 + 0.08 * openness), sb = Math.min(1, Math.max(0, (s - 0.6) / 0.4)) * Math.min(1, 0.55 + openness * 0.45);
      B.patch.style.opacity = sb.toFixed(3);
      motes(tt, MOTES, DW, DH).forEach((m, i) => { const d = dots[i]; d.setAttribute('cx', (DX + m.x + g * 40).toFixed(1)); d.setAttribute('cy', (DY + m.y).toFixed(1)); d.setAttribute('r', m.r.toFixed(1)); d.setAttribute('opacity', (m.a * s * 0.85).toFixed(3)); });
    },
    /** A fresh arrangement of the room and a fresh set of minor events, from `seed`; `t` is the game clock now. */
    newVisit,
    /** The mechanic's expression (focused, pleased, unimpressed): the matching face part is shown, nothing is redrawn. */
    setMood(m: Mood) { if (m === mood) return; mood = m; showMood(); },
    /** Make the mechanic do a gesture now (nod, shrug, lean, ...). */
    gesture(name: Gesture) { forced = { name, t: lastT }; },
    /** Step aside to make room for a slide-out panel. */
    aside(on: boolean) { asideTarget = on ? 1 : 0; },
    /** Horizontal position of the mechanic's head as a percentage of the scene width (for the speech bubble). */
    headX() { const x = ((1100 + v.personX - aside * 175 + 213) / 1600) * 100; return 82 + (x - 82) * (1 + 0.17 * focusF) - 2.5 * focusF; },
    hasCat() { return v.cat; },
    /** Point the mechanic's eyes (and a little of his head) at something in the scene for `secs` seconds. */
    look(to: LookTarget, now: number, secs = 2.4) { look = { to, until: now + secs }; },
    /** Reduced motion: events, sway, drift, idle gestures and fidgeting stop; blinking and the slow clock stay. */
    reduce(on: boolean) { reduced = on; },
    /** Character-focused framing: push in on the mechanic and quiet the background (`snap` skips the ease). */
    focus(on: boolean, snap = false) { focusTo = on ? 1 : 0; if (snap) { focusF = focusTo; applyFocus(); } },
    /** 0.72..1: strength of the sun this moment, so the 3D key light can follow the painted sunbeam. */
    sun(t: number) { return sun(t) * (0.92 + 0.08 * openness); },
  };
}
