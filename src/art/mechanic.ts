export type Mood = 'focused' | 'pleased' | 'unimpressed';
export const MOODS: Record<Mood, { label: string; line: string }> = {
  focused: { label: 'Focused', line: 'Hold still. I want one more look at that front emitter arm.' },
  pleased: { label: 'Pleased', line: 'Hear that? Both engines idling clean. We might actually have a car.' },
  unimpressed: { label: 'Unimpressed', line: 'You leaned on him for half a lap and picked slim panels. Brave.' },
};

const INK = '#12151b';
const shape = (d: string, fill: string, sw = 5) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" opacity="${o}"/>`;
const line = (d: string, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

function face(m: Mood) {
  const eye = (x: number, lid: number, look = 0) =>
    `<g class="eye" style="transform-origin:${x}px 172px">${shape(`M${x - 21} 172 Q${x} ${150 + lid} ${x + 22} ${170} Q${x} 190 ${x - 21} 172Z`, '#fbf6ee', 3)}
     <g class="pupil"><circle cx="${x + look}" cy="${173 + lid * 0.25}" r="9" fill="#2f5d50"/><circle cx="${x + look}" cy="${173 + lid * 0.25}" r="4.5" fill="${INK}"/><circle cx="${x + look + 3}" cy="${170 + lid * 0.25}" r="2.4" fill="#fff"/></g>
     ${line(`M${x - 23} ${172} Q${x} ${149 + lid} ${x + 24} ${169}`, 6)}</g>`;
  if (m === 'pleased') return `${line('M146 143 Q170 128 194 140')}${line('M230 138 Q254 125 276 139')}
    ${line('M150 175 Q171 157 192 173', 7)}${line('M232 173 Q253 156 272 171', 7)}
    ${shape('M170 224 Q214 238 256 219 Q246 262 211 264 Q180 262 170 224Z', '#5a1f22', 4)}${flat('M176 227 Q214 239 249 223 L245 233 Q213 246 181 236Z', '#fff7ee')}${flat('M190 252 Q212 240 235 251 Q213 266 190 252Z', '#d9676a')}
    ${flat('M135 200 a16 9 0 1 0 32 0 a16 9 0 1 0 -32 0', '#e0705c', 0.45)}${flat('M258 197 a16 9 0 1 0 32 0 a16 9 0 1 0 -32 0', '#e0705c', 0.45)}`;
  if (m === 'unimpressed') return `${line('M144 151 L196 153', 7)}${line('M229 133 Q254 114 280 132', 7)}
    ${eye(171, 17, 7)}${eye(253, 9, 7)}${line('M149 164 L195 164', 5)}${line('M180 238 Q205 227 224 232 Q238 236 247 244', 6)}${line('M250 238 l6 10', 3)}`;
  return `${line('M145 141 Q170 139 196 151', 7)}${line('M228 149 Q253 135 280 139', 7)}${eye(171, 5)}${eye(253, 4)}${line('M185 234 Q213 240 241 231', 6)}`;
}

/** Layered vector character: body once, face swapped per expression. */
export function mechanicSvg(mood: Mood) {
  const skin = '#b87a56', shade = '#975c40', suit = '#2f4a57', suitD = '#233944', hi = '#f2a900', hair = '#241b22';
  return [
    // legs and torso
    shape('M112 520 L96 760 L196 760 L212 600 L232 760 L338 760 L318 515Z', suitD),
    shape('M98 318 Q60 345 62 430 L90 540 L335 540 L366 425 Q368 342 322 314 L262 292 L164 292Z', suit),
    flat('M262 296 L322 316 Q362 345 362 424 L334 536 L276 536 Q318 430 262 296Z', suitD),
    shape('M164 292 L213 390 L262 292 L244 276 L182 276Z', '#d9d2c3', 4),
    line('M213 390 L214 535', 4), line('M164 292 L190 410 L213 390 L240 412 L262 292', 5),
    shape('M96 322 L134 310 L118 420 L72 414Z', hi, 4), shape('M322 316 L292 306 L312 420 L359 412Z', hi, 4),
    shape('M262 352 h52 v30 h-52z', '#ece6d4', 3), line('M270 363 h36 M270 372 h24', 4, '#a2482f'),
    shape('M106 500 h214 l3 40 h-220z', '#171a20'), shape('M192 502 h42 v32 h-42z', '#9aa3ad', 4),
    // spanner and rag in the belt
    shape('M286 470 l16 -44 q-14 -14 -2 -30 l7 17 16 4 6 -16 q16 14 0 32 l-14 48z', '#c3cbd4', 4),
    shape('M112 505 q-14 55 6 92 l22 -18 12 24 q14 -50 4 -98z', '#b8402c', 4),
    // neck, ear defenders
    shape('M180 232 L180 296 Q213 322 248 296 L246 232Z', skin), flat('M182 250 Q214 292 245 248 L246 268 Q214 306 182 270Z', shade),
    line('M148 290 Q213 345 280 288', 15), line('M148 290 Q213 345 280 288', 7, '#59616d'),
    shape('M126 262 q30 -14 38 14 l6 28 q-26 22 -40 -2z', hi), shape('M300 260 q-30 -14 -38 14 l-6 28 q26 22 40 -2z', hi),
    // crossed arms
    shape('M72 372 Q40 450 92 478 L250 478 Q268 450 244 428 L136 418 L132 366Z', suit),
    shape('M148 424 L276 410 Q312 418 300 446 L158 470 Q134 450 148 424Z', skin), shape('M126 418 l34 2 8 52 -36 6z', hi, 4),
    shape('M356 370 Q392 458 330 490 L196 500 Q170 468 200 446 L300 436 L296 368Z', suit),
    shape('M286 446 L180 456 Q150 462 156 486 Q180 506 214 498 L292 486Z', skin), shape('M290 436 l-34 6 -2 52 38 -6z', hi, 4),
    line('M170 466 l24 4 M166 479 l26 2', 4), line('M228 453 q-20 16 0 40', 8, '#3c4650'),
    // head
    '<g class="head" style="transform-origin:213px 292px">',
    shape('M130 140 Q128 88 213 84 Q298 88 296 150 L292 196 Q280 258 214 280 Q150 262 134 204Z', skin),
    flat('M262 100 Q296 122 292 196 Q282 250 226 276 Q278 226 270 150Z', shade, 0.75),
    shape('M132 170 q-24 -8 -18 22 q8 24 28 18z', skin), shape('M294 168 q24 -8 18 22 q-8 24 -26 18z', skin),
    line('M214 178 L206 207 Q213 215 226 209', 4),
    face(mood),
    line('M262 196 l16 20', 3, '#7c3f2b'),
    // hair with silver streak, goggles pushed up
    shape('M128 168 Q104 96 150 66 Q170 28 226 44 Q286 36 300 88 Q322 118 297 168 Q288 118 260 106 Q214 132 158 112 Q136 130 128 168Z', hair),
    flat('M214 48 Q262 52 276 100 Q246 78 206 76Z', '#c9ced8'), line('M150 80 q30 -26 58 -20 M160 98 q36 -8 52 -24', 4, '#4a3a46'),
    line('M130 108 Q214 74 298 106', 13), shape('M148 78 q28 -16 54 -2 q4 32 -25 34 q-30 2 -29 -32z', '#8fe6ec'), shape('M224 76 q28 -14 54 2 q0 34 -29 32 q-29 -2 -25 -34z', '#8fe6ec'),
    line('M200 82 q12 -8 26 0', 7), line('M158 84 l18 -7 M234 82 l18 -4', 5, '#fff'),
    shape('M118 197 a7 7 0 1 0 0.1 0', hi, 3),
    '</g>',
  ].join('');
}
