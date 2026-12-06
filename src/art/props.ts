import { INK } from './tokens.ts';

/** Small SVG props for the workshop scene. Each is drawn around its own origin; the scene positions and animates them. */
const sw = (w: number) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

export const clockFace = (x: number, y: number, hour: number, minute: number) => {
  const a = (deg: number, len: number) => `x2="${(Math.sin((deg * Math.PI) / 180) * len).toFixed(1)}" y2="${(-Math.cos((deg * Math.PI) / 180) * len).toFixed(1)}"`;
  return `<g transform="translate(${x} ${y})"><circle r="24" fill="#fff3d6" ${sw(4)}/>
    ${[0, 90, 180, 270].map((d) => `<line x1="${(Math.sin((d * Math.PI) / 180) * 18).toFixed(1)}" y1="${(-Math.cos((d * Math.PI) / 180) * 18).toFixed(1)}" x2="${(Math.sin((d * Math.PI) / 180) * 21).toFixed(1)}" y2="${(-Math.cos((d * Math.PI) / 180) * 21).toFixed(1)}" ${sw(2.5)}/>`).join('')}
    <line x1="0" y1="0" ${a(((hour % 12) + minute / 60) * 30, 11)} ${sw(4)}/><line x1="0" y1="0" ${a(minute * 6, 17)} ${sw(3)}/>
    <line class="ck-s" x1="0" y1="3" x2="0" y2="-19" stroke="#e8412f" stroke-width="2" stroke-linecap="round"/><circle r="3" fill="${INK}"/></g>`;
};

/** A ginger cat asleep on a box, facing left; `.cat-tail`, `.cat-ear`, `.cat-shut` and `.cat-open` are animated. */
export const cat = (x: number, y: number) => `<g transform="translate(${x} ${y})">
  <g class="cat-tail" data-px="28" data-py="-8"><path d="M28 -8 q24 0 24 -22 q0 -10 -9 -12" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M28 -8 q24 0 24 -22 q0 -10 -9 -12" fill="none" stroke="#e08a3c" stroke-width="7" stroke-linecap="round"/></g>
  <path d="M-30 0 q-4 -30 30 -30 q36 0 32 30z" fill="#e08a3c" ${sw(4)}/><path d="M-6 -29 l4 12 M8 -29 l3 14 M20 -26 l1 12" stroke="#b9621f" stroke-width="3.5" stroke-linecap="round"/>
  <g class="cat-head"><circle cx="-26" cy="-22" r="13" fill="#e08a3c" ${sw(4)}/>
  <g class="cat-ear" data-px="-33" data-py="-32"><path d="M-37 -30 l1 -16 l10 10z" fill="#e08a3c" ${sw(3.5)}/></g><path d="M-23 -33 l8 -12 l3 15z" fill="#e08a3c" ${sw(3.5)}/>
  <g class="cat-shut"><path d="M-34 -22 q3 3 7 0 M-23 -22 q3 3 7 0" fill="none" ${sw(2.5)}/></g>
  <g class="cat-open" visibility="hidden"><ellipse cx="-30" cy="-22" rx="3" ry="3.6" fill="#b6f08a" ${sw(1.8)}/><ellipse cx="-19" cy="-22" rx="3" ry="3.6" fill="#b6f08a" ${sw(1.8)}/><path d="M-30 -24.5v5 M-19 -24.5v5" stroke="${INK}" stroke-width="1.8"/></g>
  <path d="M-27 -15 l-2 2 l4 0z" fill="#ff9bb0"/></g></g>`;

export const note = (c: string) => `<rect x="-17" y="0" width="34" height="32" fill="${c}" ${sw(3)}/><path d="M-9 14h18M-9 22h12" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" opacity=".7"/><circle cx="0" cy="5" r="3.6" fill="#e8412f" ${sw(1.8)}/>`;

export const bucket = (x: number, y: number) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="2" rx="34" ry="8" fill="#000" opacity=".25"/><path d="M-30 -52 L-24 0 q24 9 48 0 L30 -52z" fill="#3e8fd0" ${sw(4)}/><ellipse cx="0" cy="-52" rx="30" ry="7" fill="#2a5f90" ${sw(4)}/><path d="M-30 -48 q30 -34 60 0" fill="none" ${sw(3)}/><path d="M-26 -30 h52" stroke="#ffc23d" stroke-width="5"/></g>`;
export const crate = (x: number, y: number) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="2" rx="48" ry="9" fill="#000" opacity=".25"/><rect x="-42" y="-58" width="84" height="58" fill="#b6803c" ${sw(4)}/><path d="M-42 -38h84M-42 -19h84" ${sw(3)} fill="none"/><path d="M-42 -58 L42 0M42 -58 L-42 0" stroke="${INK}" stroke-width="3" opacity=".55"/></g>`;
export const coil = (x: number, y: number) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="2" rx="46" ry="9" fill="#000" opacity=".25"/>${[0, 1, 2].map((i) => `<ellipse cx="0" cy="${-8 - i * 9}" rx="${40 - i * 2}" ry="12" fill="none" stroke="${INK}" stroke-width="12"/><ellipse cx="0" cy="${-8 - i * 9}" rx="${40 - i * 2}" ry="12" fill="none" stroke="#ffc23d" stroke-width="6"/>`).join('')}</g>`;

/** A small silhouette crew member seen through the door, drawn around their feet; legs and arms are `.wl`, `.wr`, `.al`, `.ar`; one carry prop is shown. */
export const worker = () => `<g class="worker" visibility="hidden"><g class="wk" transform="scale(.95)">
  <g class="wl" data-px="0" data-py="-56"><path d="M-5 -56 V0 h12" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M-5 -56 V0 h12" fill="none" stroke="#2b2745" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>
  <g class="wr" data-px="0" data-py="-56"><path d="M5 -56 V0 h12" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 -56 V0 h12" fill="none" stroke="#3a3560" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>
  <rect x="-15" y="-106" width="30" height="54" rx="9" fill="#2b2745" ${sw(3.5)}/><circle cx="2" cy="-120" r="11" fill="#2b2745" ${sw(3.5)}/><path d="M-9 -122 q11 -14 23 -2z" fill="#ffc23d" ${sw(2.5)}/>
  <g class="al" data-px="0" data-py="-98"><path d="M0 -98 l-6 36" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M0 -98 l-6 36" stroke="#3a3560" stroke-width="7" stroke-linecap="round"/></g>
  <g class="carry c-box" visibility="hidden"><rect x="6" y="-90" width="34" height="26" fill="#b6803c" ${sw(3)}/></g>
  <g class="carry c-tyre" visibility="hidden"><circle cx="22" cy="-70" r="19" fill="#22262e" ${sw(3)}/><circle cx="22" cy="-70" r="7" fill="#8c9bb0"/></g>
  <g class="ar" data-px="0" data-py="-98"><path d="M0 -98 l10 36" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M0 -98 l10 36" stroke="#2b2745" stroke-width="7" stroke-linecap="round"/></g></g></g>`;

export const birds = (n: number) => `<g class="birds" visibility="hidden">${Array.from({ length: n }, () => `<path class="bird" d="M-8 0 Q-4 -8 0 0 Q4 -8 8 0" fill="none" ${sw(2.6)}/>`).join('')}</g>`;

/** A little floor-cleaning puck: seen from the side, drawn around its middle on the floor. */
export const bot = () => `<g class="bot" visibility="hidden"><ellipse cx="0" cy="6" rx="42" ry="7" fill="#000" opacity=".28"/><path d="M-36 4 a36 14 0 0 1 72 0z" fill="#d8d4c6" ${sw(3.5)}/><rect x="-36" y="-1" width="72" height="5" fill="#ffc23d" ${sw(2.5)}/><circle class="led" cx="16" cy="-7" r="3.5" fill="#14c4b8" ${sw(1.5)}/><path d="M-38 8 q-8 2 -10 -2" fill="none" ${sw(3)}/></g>`;
