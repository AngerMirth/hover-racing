/**
 * The wardrobe: what a character can wear, as pure data (no drawing here, so every rule can be tested).
 *
 * A garment is a rule that turns a three-colour palette into PAINT OPERATIONS on the body: bands, patches, stripes, buttons, a collar, a belt. Because a garment is
 * built from rules (symmetric by construction, hems measured from the body, sleeves ending where the arm does) a belt cannot be on backwards and a trouser leg cannot
 * be longer than the leg. The painter (dress.ts) only executes these operations; test/wardrobe.test.ts replays them to prove the rules hold for every garment in every colourway.
 *
 * Coordinates. torso: y up from the hips in the torso's own space (hip bottom -0.14, waist 0.04, neck 0.5); arm: distance from the shoulder (0 shoulder, 0.29 elbow, 0.57 wrist);
 * leg: distance down from the hip (0.44 knee, 0.87 ankle); skirt: torso y. Azimuth in degrees round the body: on the torso 0 = front, +90 = the figure's left, 180 = back.
 * On a limb 0 = outward (away from the body), +90 = forward, -90 = back, 180 = inward, the same for both sides: the painter mirrors one side.
 */
export type Fab = 'cotton' | 'denim' | 'knit' | 'suit' | 'leather' | 'nylon' | 'fleece' | 'canvas';
export const SKIN = '@skin';
export interface Pal { id: string; name: string; a: string; b: string; c: string }
export type Zone = 'torso' | 'arm' | 'leg' | 'skirt';
export type Op =
  | { k: 'band'; z: Zone; y0: number; y1: number; col: string; fab?: Fab; az?: number; hw?: number; asym?: boolean }
  | { k: 'poly'; z: Zone; pts: [number, number][]; col: string; asym?: boolean }
  | { k: 'dots'; z: Zone; az: number; ys: number[]; col: string; r: number }
  | { k: 'pat'; z: Zone; pat: 'check' | 'pin' | 'dots' | 'camo'; y0: number; y1: number; col: string; sz: number };
export type Slot = 'top' | 'outer' | 'bottom' | 'shoes' | 'extra';
export interface Skirt { hem: number; flare: number; ops: Op[] }
export interface Shoe { col: string; sole: string; h: 'low' | 'ankle' | 'high' | 'knee'; w: number; hgt: number; len: number }
export interface Piece {
  ops: Op[];
  /** tops and outer layers: where the hem sits (torso y) and how far the sleeve reaches down the arm (0 = none) */
  hem?: number; sleeve?: number; tucked?: boolean; neck?: string; hood?: string; pad?: string; fit?: number;
  /** bottoms: how far down the leg the cloth reaches, a belt loop row, a skirt, an over-the-top piece (dungarees) */
  legHem?: number; loops?: boolean; skirt?: Skirt; over?: boolean; tail?: Skirt;
  shoe?: Shoe; glove?: string; scarf?: string;
}
export type Sex = 'm' | 'f';
/** `only` limits a garment to one body: skirts and the feminine cuts are for the female frame, nothing is male-only */
export interface Garment { id: string; name: string; slot: Slot; style: Style; only?: Sex; make: (p: Pal, under?: string) => Piece }
export type Style = 'casual' | 'smart' | 'sport' | 'work' | 'race' | 'cosy';

// ---------- colour helpers
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
export const mix = (c: string, t: string, k: number) => { if (c === SKIN) return c; const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map((i) => hex2(p(c, i) + (p(t, i) - p(c, i)) * k)).join(''); };
export const dark = (c: string, k = 0.2) => mix(c, '#000000', k), light = (c: string, k = 0.2) => mix(c, '#ffffff', k);

// ---------- palettes: 24 everyday colourways, then 8 team liveries
const P = (id: string, name: string, a: string, b: string, c: string): Pal => ({ id, name, a, b, c });
export const PALS: Pal[] = [
  P('white', 'White', '#eceae4', '#c9c6bd', '#3a3d46'), P('black', 'Black', '#25262c', '#14151a', '#c9ced8'), P('charcoal', 'Charcoal', '#4a4e58', '#2f323a', '#e0b84a'), P('grey', 'Grey', '#9a9ea8', '#6a6e78', '#2c4a7a'),
  P('navy', 'Navy', '#2b3d62', '#1b2742', '#e8e4dc'), P('denim', 'Denim blue', '#4a6a96', '#2f4668', '#e8dcc0'), P('sky', 'Sky', '#7fa9d6', '#4e78a6', '#f0f0ea'), P('forest', 'Forest', '#3f6a4a', '#264530', '#e0d6b0'),
  P('olive', 'Olive', '#6b7040', '#444828', '#d9cf9a'), P('khaki', 'Khaki', '#b7a47a', '#8c7b55', '#2f3a4a'), P('tan', 'Tan', '#c9a77a', '#9a7a50', '#3a2a20'), P('brown', 'Brown', '#6a4630', '#43291a', '#d8c2a0'),
  P('burgundy', 'Burgundy', '#7a2b3a', '#4c1824', '#e6d4b8'), P('red', 'Red', '#c4352f', '#8a1f1c', '#f2f0ea'), P('orange', 'Orange', '#df7a2c', '#a24c14', '#2a2d38'), P('mustard', 'Mustard', '#d8a52f', '#9a7316', '#2a2d38'),
  P('teal', 'Teal', '#2f8f8a', '#1c5f5c', '#f2e8d0'), P('purple', 'Purple', '#6c4fa0', '#44306a', '#e8d27a'), P('pink', 'Pink', '#d96a9a', '#a03f6a', '#f2ecec'), P('lavender', 'Lavender', '#a898d0', '#7a6aa8', '#3a3050'),
  P('mint', 'Mint', '#8cc9a8', '#5a9a78', '#2f3a4a'), P('cream', 'Cream', '#ecdcb8', '#cdb88a', '#6a3a2a'), P('rust', 'Rust', '#a6502a', '#6c3016', '#e8d8b8'), P('plum', 'Plum', '#5a2f56', '#381c36', '#d8b8d0'),
  P('t-red', 'Circuit red', '#d42f2a', '#f2f0ea', '#15151a'), P('t-blue', 'Sky team', '#2a7ad6', '#f2f0ea', '#ffd23a'), P('t-lime', 'Lime team', '#8ed23a', '#1a1d24', '#f2f0ea'), P('t-gold', 'Gold team', '#e3b43a', '#1a1d24', '#f2f0ea'),
  P('t-violet', 'Violet team', '#5b3fb0', '#e8e4dc', '#35e0d0'), P('t-graphite', 'Graphite team', '#2e323c', '#c9ced8', '#ff6a2a'), P('t-ice', 'Ice team', '#d8e8f2', '#3a6aa0', '#f0584a'), P('t-emerald', 'Emerald team', '#127a58', '#e8e4dc', '#ffd23a'),
];
export const pal = (id: string) => PALS.find((p) => p.id === id);

// ---------- builders
const HEM = { crop: 0.15, hip: 0.0, long: -0.11, tuck: -0.14 } as const, SLEEVE = { none: 0, short: 0.15, three: 0.43, long: 0.575 } as const, NECK = 0.535, TOP = 0.58, WAIST = 0.075, CROTCH = -0.14, WRIST = 0.575, ANKLE = 0.87;
type Role = 'a' | 'b' | 'c';
interface TopOpts {
  sleeve: keyof typeof SLEEVE; hem: keyof typeof HEM; neck?: 'crew' | 'v' | 'scoop' | 'boat' | 'collar' | 'henley' | 'turtle' | 'hood' | 'zip' | 'cami' | 'mandarin' | 'lapel';
  fab?: Fab; fit?: number; sleeveCol?: Role; trim?: boolean; cuff?: boolean; pocket?: 'chest' | 'patch2' | 'flap' | 'kanga' | 'zip2'; stripe?: 'hoops' | 'chest' | 'block' | 'side' | 'sleeve' | 'yoke' | 'quilt';
  closure?: 'buttons' | 'zip'; elbow?: boolean; epaulette?: boolean; patch?: 'left' | 'sponsor'; pat?: 'check' | 'pin' | 'dots' | 'camo'; open?: boolean; tail?: number; hoodCol?: Role; collarCol?: Role; body?: Role; belt?: boolean; kneeless?: boolean;
}
type Body = Op extends infer O ? (O extends Op ? Omit<O, 'z'> : never) : never;
const seq = (a: number, b: number, step: number) => { const r: number[] = []; for (let y = a; y <= b + 1e-9; y += step) r.push(+y.toFixed(3)); return r; };
/** a pocket: a darker patch with a lighter top edge, mirrored for a pair */
const pocket = (z: Zone, az: number, y0: number, y1: number, hw: number, col: string): Op[] => [{ k: 'band', z, y0, y1, col: dark(col, 0.16), az, hw }, { k: 'band', z, y0: y1 - 0.012, y1, col: light(col, 0.12), az, hw }];
const both = (f: (s: 1 | -1) => Op[]): Op[] => [...f(1), ...f(-1)];

function layer(o: TopOpts, outer: boolean) {
  return (p: Pal, under?: string): Piece => {
    const A = p[o.body ?? 'a'], B = p.b, C = p.c, hemY = HEM[o.hem], SC = p[o.sleeveCol ?? o.body ?? 'a'], ops: Op[] = [], T = (op: Body) => { ops.push({ z: 'torso', ...op } as Op); };
    const inner = under ?? B, sl = SLEEVE[o.sleeve], fab = o.fab ?? 'cotton';
    T({ k: 'band', y0: hemY, y1: TOP, col: A, fab });
    if (o.pat) T({ k: 'pat', pat: o.pat, y0: hemY, y1: TOP, col: B, sz: 0.045 });
    if (o.trim) T({ k: 'band', y0: hemY, y1: hemY + 0.035, col: B });
    // front: an open jacket shows what is under it down the middle
    if (o.open && o.neck === 'lapel') T({ k: 'poly', pts: [[-16, TOP], [16, TOP], [3, 0.26], [-3, 0.26]], col: inner });
    else if (o.open) { T({ k: 'band', y0: hemY, y1: NECK, col: inner, az: 0, hw: 13 }); T({ k: 'band', y0: hemY, y1: NECK, col: dark(A, 0.25), az: 13, hw: 1.6 }); T({ k: 'band', y0: hemY, y1: NECK, col: dark(A, 0.25), az: -13, hw: 1.6 }); }
    // neckline
    const n = o.neck ?? 'crew';
    if (n === 'crew' || n === 'hood' || n === 'zip' || n === 'henley' || n === 'collar' || n === 'mandarin') T({ k: 'band', y0: NECK, y1: TOP, col: SKIN });
    if (n === 'v') T({ k: 'poly', pts: [[-36, TOP], [36, TOP], [0, 0.4]], col: SKIN });
    if (n === 'scoop') T({ k: 'poly', pts: [[-44, TOP], [44, TOP], [32, 0.46], [0, 0.41], [-32, 0.46]], col: SKIN });
    if (n === 'boat') T({ k: 'band', y0: 0.49, y1: TOP, col: SKIN, az: 0, hw: 75 });
    if (n === 'cami') { T({ k: 'band', y0: 0.37, y1: TOP, col: SKIN }); T({ k: 'band', y0: 0.37, y1: 0.5, col: A, az: 0, hw: 0 }); for (const s of [1, -1]) T({ k: 'band', y0: 0.37, y1: TOP, col: A, az: s * 22, hw: 4.5 }); }
    if (n === 'turtle') T({ k: 'band', y0: 0.5, y1: TOP, col: dark(A, 0.08) });
    if (n === 'collar' || n === 'lapel') {
      const cc = p[o.collarCol ?? 'a'], cd = outer ? dark(cc, 0.12) : cc;
      T({ k: 'band', y0: 0.525, y1: 0.575, col: cd });
      for (const s of [1, -1]) T({ k: 'poly', pts: n === 'lapel' ? [[s * 15, 0.545], [s * 40, 0.53], [s * 38, 0.43], [s * 14, 0.27], [s * 3, 0.255]] : [[s * 2, 0.545], [s * 36, 0.55], [s * 12, 0.425]], col: n === 'lapel' ? dark(A, 0.14) : light(cd, 0.08) });
      if (n === 'lapel') for (const s of [1, -1]) T({ k: 'band', y0: 0.28, y1: 0.44, col: dark(A, 0.3), az: s * 14, hw: 0.7 });
    }
    if (n === 'mandarin') T({ k: 'band', y0: 0.5, y1: 0.55, col: dark(A, 0.1) });
    if (n === 'henley') { T({ k: 'band', y0: 0.38, y1: 0.52, col: dark(A, 0.12), az: 0, hw: 4.5 }); T({ k: 'dots', az: 0, ys: [0.41, 0.45, 0.49], col: light(A, 0.5), r: 0.006 } as never); }
    if (n === 'hood') { T({ k: 'band', y0: 0.5, y1: 0.54, col: dark(A, 0.18) }); for (const s of [1, -1]) T({ k: 'band', y0: 0.3, y1: 0.5, col: '#e8e4dc', az: s * 9, hw: 1.2 }); }
    if (o.closure === 'zip' || n === 'zip') { T({ k: 'band', y0: hemY, y1: 0.54, col: '#b9c0cc', az: 0, hw: 1.2 }); T({ k: 'band', y0: 0.48, y1: 0.54, col: dark(A, 0.3), az: 0, hw: 3 }); }
    if (o.closure === 'buttons') T({ k: 'dots', az: 0, ys: seq(Math.max(hemY + 0.05, 0.1), 0.46, 0.075), col: light(A, 0.55), r: 0.007 } as never);
    // pockets, stripes, patches
    if (o.pocket === 'chest') for (const q of pocket('torso', 30, 0.31, 0.38, 9, A)) ops.push({ ...q, asym: true } as Op);
    if (o.pocket === 'patch2') for (const s of [1, -1] as const) for (const q of pocket('torso', s * 30, 0.3, 0.38, 9, A)) ops.push(q);
    if (o.pocket === 'flap') for (const s of [1, -1] as const) for (const q of pocket('torso', s * 34, Math.max(hemY + 0.03, 0.05), Math.max(hemY + 0.11, 0.13), 14, A)) ops.push(q);
    if (o.pocket === 'kanga') ops.push({ z: 'torso', k: 'poly', pts: [[-40, 0.12], [40, 0.12], [48, -0.06], [-48, -0.06]], col: dark(A, 0.14) });
    if (o.pocket === 'zip2') for (const s of [1, -1] as const) ops.push({ z: 'torso', k: 'band', y0: 0.05, y1: 0.2, col: '#b9c0cc', az: s * 36, hw: 1.2 });
    if (o.stripe === 'hoops') for (const y of seq(hemY + 0.02, 0.48, 0.07)) T({ k: 'band', y0: y, y1: y + 0.035, col: C });
    if (o.stripe === 'chest') { T({ k: 'band', y0: 0.27, y1: 0.34, col: B }); T({ k: 'band', y0: 0.245, y1: 0.262, col: C }); }
    if (o.stripe === 'block') { T({ k: 'band', y0: 0.37, y1: TOP, col: C }); for (const s of [1, -1]) T({ k: 'band', y0: hemY, y1: 0.4, col: B, az: s * 88, hw: 34 }); }
    if (o.stripe === 'side') for (const s of [1, -1]) T({ k: 'band', y0: hemY, y1: 0.46, col: C, az: s * 90, hw: 4 });
    if (o.stripe === 'yoke') T({ k: 'band', y0: 0.4, y1: TOP, col: B });
    if (o.stripe === 'quilt') for (const y of seq(hemY + 0.06, 0.5, 0.075)) T({ k: 'band', y0: y, y1: y + 0.01, col: dark(A, 0.22) });
    if (o.patch === 'left') ops.push({ z: 'torso', k: 'band', y0: 0.34, y1: 0.4, col: C, az: 28, hw: 7, asym: true });
    if (o.patch === 'sponsor') { T({ k: 'band', y0: 0.31, y1: 0.4, col: B, az: 0, hw: 30 }); T({ k: 'band', y0: 0.335, y1: 0.375, col: C, az: 0, hw: 20 }); }
    // arms
    if (sl > 0) {
      const arm = (op: Omit<Extract<Op, { k: 'band' }>, 'z'>) => ops.push({ z: 'arm', ...op });
      arm({ k: 'band', y0: 0, y1: sl, col: SC, fab });
      if (o.pat) ops.push({ z: 'arm', k: 'pat', pat: o.pat, y0: 0, y1: sl, col: B, sz: 0.045 });
      if (o.cuff) arm({ k: 'band', y0: sl - 0.04, y1: sl, col: B });
      if (o.sleeve === 'short' && o.trim) arm({ k: 'band', y0: sl - 0.025, y1: sl, col: B });
      if (o.stripe === 'sleeve') { arm({ k: 'band', y0: 0, y1: sl, col: C, az: 0, hw: 7 }); }
      if (o.stripe === 'side' || o.stripe === 'block') arm({ k: 'band', y0: 0, y1: sl, col: o.stripe === 'side' ? C : B, az: 0, hw: o.stripe === 'side' ? 5 : 40 });
      if (o.stripe === 'hoops') for (const y of seq(0.03, sl - 0.04, 0.07)) arm({ k: 'band', y0: y, y1: y + 0.035, col: C });
      if (o.stripe === 'quilt') for (const y of seq(0.06, sl - 0.03, 0.075)) arm({ k: 'band', y0: y, y1: y + 0.01, col: dark(SC, 0.22) });
      if (o.elbow && sl >= 0.4) arm({ k: 'band', y0: 0.23, y1: 0.35, col: dark(SC, 0.18), az: -90, hw: 30 });
      if (o.epaulette) arm({ k: 'band', y0: 0, y1: 0.05, col: C });
    } else if (n !== 'cami') for (const s of [1, -1]) T({ k: 'band', y0: 0.3, y1: 0.52, col: SKIN, az: s * 95, hw: 14 });
    else for (const s of [1, -1]) T({ k: 'band', y0: 0.3, y1: 0.52, col: SKIN, az: s * 95, hw: 40 });
    const tail: Skirt | undefined = o.tail !== undefined ? { hem: o.tail, flare: 0.035, ops: [{ z: 'skirt', k: 'band', y0: -1, y1: 1, col: A, fab }, { z: 'skirt', k: 'band', y0: o.tail, y1: o.tail + 0.03, col: B }] } : undefined;
    return { ops, hem: hemY, sleeve: sl, tucked: o.hem === 'tuck', neck: n === 'turtle' ? dark(A, 0.08) : undefined, hood: n === 'hood' ? p[o.hoodCol ?? 'a'] : undefined, pad: o.epaulette ? C : sl > 0 ? SC : SKIN, fit: o.fit ?? 1, tail };
  };
}
interface BotOpts { len: 'shorts' | 'bermuda' | 'knee' | 'capri' | 'full'; fit?: number; fab?: Fab; belt?: boolean; elastic?: boolean; cuff?: boolean; pocket?: 'jeans' | 'cargo' | 'pleat' | 'zip'; stripe?: 'side' | 'double'; knee?: boolean; stitch?: boolean; body?: Role; pat?: 'check' | 'pin' | 'camo'; bib?: boolean; hemTrim?: boolean }
const LEG = { shorts: 0.24, bermuda: 0.36, knee: 0.46, capri: 0.62, full: 0.865 } as const;
function bottom(o: BotOpts) {
  return (p: Pal): Piece => {
    const A = p[o.body ?? 'a'], B = p.b, C = p.c, fab = o.fab ?? 'cotton', hemD = LEG[o.len], ops: Op[] = [];
    const t = (op: Omit<Extract<Op, { k: 'band' }>, 'z'>) => ops.push({ z: 'torso', ...op });
    t({ k: 'band', y0: CROTCH, y1: WAIST, col: A, fab });
    if (o.pat) ops.push({ z: 'torso', k: 'pat', pat: o.pat, y0: CROTCH, y1: WAIST, col: B, sz: 0.05 }, { z: 'leg', k: 'pat', pat: o.pat, y0: 0, y1: hemD, col: B, sz: 0.05 });
    if (o.elastic) t({ k: 'band', y0: WAIST - 0.02, y1: WAIST, col: B });
    else t({ k: 'band', y0: WAIST - 0.012, y1: WAIST, col: dark(A, 0.2) });
    if (o.pocket === 'jeans') { for (const s of [1, -1] as const) { ops.push({ z: 'torso', k: 'poly', pts: [[s * 6, WAIST - 0.01], [s * 38, WAIST - 0.01], [s * 30, 0.0], [s * 6, 0.0]], col: dark(A, 0.14) }); for (const q of pocket('torso', s * 156, -0.08, 0.02, 12, A)) ops.push(q); } }
    if (o.pocket === 'pleat') for (const s of [1, -1] as const) ops.push({ z: 'torso', k: 'band', y0: -0.12, y1: WAIST - 0.015, col: dark(A, 0.2), az: s * 14, hw: 0.8 });
    if (o.pocket === 'zip') ops.push({ z: 'torso', k: 'band', y0: -0.03, y1: WAIST - 0.01, col: '#b9c0cc', az: 0, hw: 1 });
    const leg = (op: Omit<Extract<Op, { k: 'band' }>, 'z'>) => ops.push({ z: 'leg', ...op });
    leg({ k: 'band', y0: 0, y1: hemD, col: A, fab });
    if (o.stitch) { leg({ k: 'band', y0: 0, y1: hemD, col: '#d8b060', az: 0, hw: 1.2 }); leg({ k: 'band', y0: 0, y1: hemD, col: '#d8b060', az: 180, hw: 1.2 }); }
    if (o.pocket === 'cargo') { for (const q of pocket('leg', 0, 0.14, 0.3, 17, A)) ops.push({ ...q, z: 'leg' } as Op); ops.push({ z: 'leg', k: 'band', y0: 0.14, y1: 0.16, col: light(A, 0.15), az: 0, hw: 17 }); }
    if (o.pocket === 'pleat') leg({ k: 'band', y0: 0, y1: hemD, col: dark(A, 0.22), az: 90, hw: 0.9 });
    if (o.stripe === 'side') leg({ k: 'band', y0: 0, y1: hemD, col: C, az: 0, hw: 6 });
    if (o.stripe === 'double') { leg({ k: 'band', y0: 0, y1: hemD, col: C, az: -6, hw: 2.2 }); leg({ k: 'band', y0: 0, y1: hemD, col: C, az: 6, hw: 2.2 }); }
    if (o.knee) leg({ k: 'band', y0: 0.432, y1: 0.448, col: dark(A, 0.22) });
    if (o.cuff) leg({ k: 'band', y0: hemD - 0.05, y1: hemD, col: B });
    if (o.hemTrim) leg({ k: 'band', y0: hemD - 0.012, y1: hemD, col: dark(A, 0.25) });
    if (o.bib) {
      const bib = (op: Omit<Extract<Op, { k: 'band' }>, 'z'>) => ops.push({ z: 'torso', ...op });
      bib({ k: 'band', y0: WAIST, y1: 0.4, col: A, fab, az: 0, hw: 34 }); for (const s of [1, -1]) bib({ k: 'band', y0: 0.4, y1: 0.54, col: A, fab, az: s * 22, hw: 6.5 });
      for (const q of pocket('torso', 0, 0.17, 0.27, 16, A)) ops.push(q);
      ops.push({ z: 'torso', k: 'dots', az: 22, ys: [0.395], col: '#d8c070', r: 0.009 }, { z: 'torso', k: 'dots', az: -22, ys: [0.395], col: '#d8c070', r: 0.009 });
    }
    return { ops, legHem: hemD, loops: !!o.belt, fit: o.fit ?? 1, over: !!o.bib };
  };
}
interface SkirtOpts { hem: number; flare: number; pleats?: boolean; fab?: Fab; legs?: 'bare' | 'tights'; stripe?: boolean; pencil?: boolean; body?: Role; trim?: boolean }
function skirt(o: SkirtOpts) {
  return (p: Pal): Piece => {
    const A = p[o.body ?? 'a'], B = p.b, yHem = -0.02 - o.hem, ops: Op[] = [], fab = o.fab ?? 'cotton', S = (op: Omit<Extract<Op, { k: 'band' }>, 'z'>) => ops.push({ z: 'skirt', ...op });
    S({ k: 'band', y0: yHem - 0.05, y1: 0.09, col: A, fab });
    if (o.pleats) for (let a = 0; a < 360; a += 20) S({ k: 'band', y0: yHem - 0.05, y1: WAIST - 0.03, col: dark(A, 0.14), az: a - 180, hw: 2 });
    if (o.stripe) S({ k: 'band', y0: yHem, y1: yHem + 0.03, col: B });
    if (o.trim) S({ k: 'band', y0: yHem - 0.05, y1: yHem + 0.012, col: dark(A, 0.25) });
    const torso: Op[] = [{ z: 'torso', k: 'band', y0: CROTCH, y1: WAIST, col: A, fab }, { z: 'torso', k: 'band', y0: WAIST - 0.02, y1: WAIST, col: B }];
    const leg: Op[] = o.legs === 'tights' ? [{ z: 'leg', k: 'band', y0: 0, y1: ANKLE, col: dark(B, 0.2), fab: 'knit' }] : [];
    return { ops: [...torso, ...leg], legHem: o.legs === 'tights' ? ANKLE : 0, skirt: { hem: o.hem, flare: o.flare, ops }, fit: 1 };
  };
}
interface ShoeOpts { h: Shoe['h']; w?: number; hgt?: number; len?: number; sole?: string; soleDark?: boolean; shin?: Role }
function shoe(o: ShoeOpts) {
  return (p: Pal): Piece => {
    const ops: Op[] = [], shaft = o.h === 'knee' ? 0.5 : o.h === 'high' ? 0.7 : 0;
    if (shaft) ops.push({ z: 'leg', k: 'band', y0: shaft, y1: ANKLE, col: p.a, fab: 'leather' }, { z: 'leg', k: 'band', y0: shaft, y1: shaft + 0.02, col: p.b });
    if (o.h === 'ankle') ops.push({ z: 'leg', k: 'band', y0: ANKLE - 0.09, y1: ANKLE, col: p.a, fab: 'leather' });
    return { ops, shoe: { col: p.a, sole: o.sole ?? (o.soleDark ? dark(p.b, 0.3) : p.c), h: o.h, w: o.w ?? 1, hgt: o.hgt ?? 1, len: o.len ?? 1 } };
  };
}
const extra = (f: (p: Pal) => Piece) => f;

/** the skirt's radius at torso height y: a waist-hugging top flaring to the hem; a coat's tail is the same shape, kept outside a skirt by the painter */
export const SKIRT_TOP = WAIST;
export const skirtR = (y: number, hemY: number, flare: number, r0 = 0.17) => { const u = Math.max(0, Math.min(1, (SKIRT_TOP - y) / (SKIRT_TOP - hemY))), t = Math.min(1, u * 4); return r0 + 0.05 * (1 - (1 - t) * (1 - t)) + flare * Math.pow(u, 1.4); };
export const skirtHemY = (k: Skirt, tail: boolean) => (tail ? k.hem : -0.02 - k.hem);

// ---------- the catalogue
const G = (slot: Slot, style: Style, id: string, name: string, make: Garment['make']): Garment => ({ id, name, slot, style, make });
const tp = (style: Style, id: string, name: string, o: TopOpts) => G('top', style, id, name, layer(o, false));
const ot = (style: Style, id: string, name: string, o: TopOpts) => G('outer', style, id, name, layer(o, true));
const bt = (style: Style, id: string, name: string, o: BotOpts) => G('bottom', style, id, name, bottom(o));
const sk = (style: Style, id: string, name: string, o: SkirtOpts) => G('bottom', style, id, name, skirt(o));
const sh = (style: Style, id: string, name: string, o: ShoeOpts) => G('shoes', style, id, name, shoe(o));

export const TOPS: Garment[] = [
  tp('casual', 'tee', 'T-shirt', { sleeve: 'short', hem: 'hip', fab: 'cotton' }), tp('casual', 'tee-long', 'Long-sleeve tee', { sleeve: 'long', hem: 'hip', cuff: false }), tp('casual', 'tee-stripe', 'Breton stripe tee', { sleeve: 'long', hem: 'hip', stripe: 'hoops', neck: 'boat' }),
  tp('casual', 'tee-hoops', 'Striped tee', { sleeve: 'short', hem: 'hip', stripe: 'hoops' }), tp('casual', 'tee-chest', 'Chest-band tee', { sleeve: 'short', hem: 'hip', stripe: 'chest' }), tp('casual', 'tee-v', 'V-neck tee', { sleeve: 'short', hem: 'hip', neck: 'v' }),
  tp('casual', 'tee-scoop', 'Scoop-neck tee', { sleeve: 'short', hem: 'hip', neck: 'scoop' }), tp('casual', 'tee-crop', 'Crop tee', { sleeve: 'short', hem: 'crop' }), tp('casual', 'tee-big', 'Oversized tee', { sleeve: 'short', hem: 'long', fit: 1.16 }),
  tp('casual', 'tee-logo', 'Logo tee', { sleeve: 'short', hem: 'hip', patch: 'left' }), tp('sport', 'tee-raglan', 'Baseball tee', { sleeve: 'three', hem: 'hip', sleeveCol: 'b', neck: 'crew' }), tp('casual', 'tank', 'Tank top', { sleeve: 'none', hem: 'hip', neck: 'scoop' }),
  tp('casual', 'tank-stripe', 'Striped tank', { sleeve: 'none', hem: 'hip', stripe: 'hoops', neck: 'scoop' }), tp('casual', 'cami', 'Camisole', { sleeve: 'none', hem: 'hip', neck: 'cami' }), tp('casual', 'tunic', 'Tunic', { sleeve: 'three', hem: 'long', neck: 'v', fit: 1.08 }),
  tp('smart', 'polo', 'Polo shirt', { sleeve: 'short', hem: 'hip', neck: 'collar', closure: 'buttons', collarCol: 'b', trim: true }), tp('smart', 'polo-long', 'Long-sleeve polo', { sleeve: 'long', hem: 'hip', neck: 'collar', closure: 'buttons', collarCol: 'b', cuff: true }),
  tp('smart', 'polo-stripe', 'Striped polo', { sleeve: 'short', hem: 'hip', neck: 'collar', closure: 'buttons', stripe: 'hoops', collarCol: 'b' }), tp('casual', 'henley', 'Henley', { sleeve: 'long', hem: 'hip', neck: 'henley' }),
  tp('cosy', 'sweater', 'Knit sweater', { sleeve: 'long', hem: 'hip', fab: 'knit', fit: 1.1, trim: true, cuff: true }), tp('cosy', 'sweater-v', 'V-neck sweater', { sleeve: 'long', hem: 'hip', fab: 'knit', neck: 'v', trim: true, cuff: true, fit: 1.08 }),
  tp('cosy', 'sweater-stripe', 'Striped jumper', { sleeve: 'long', hem: 'hip', fab: 'knit', stripe: 'hoops', fit: 1.1, trim: true }), tp('cosy', 'turtle', 'Turtleneck', { sleeve: 'long', hem: 'hip', fab: 'knit', neck: 'turtle', fit: 1.04 }),
  tp('cosy', 'hoodie', 'Hoodie', { sleeve: 'long', hem: 'long', neck: 'hood', fab: 'fleece', fit: 1.14, pocket: 'kanga', trim: true, cuff: true, hoodCol: 'a' }), tp('cosy', 'hoodie-zip', 'Zip hoodie', { sleeve: 'long', hem: 'long', neck: 'hood', fab: 'fleece', fit: 1.14, closure: 'zip', pocket: 'zip2', trim: true, cuff: true, hoodCol: 'a' }),
  tp('cosy', 'sweatshirt', 'Sweatshirt', { sleeve: 'long', hem: 'hip', fab: 'fleece', fit: 1.12, trim: true, cuff: true }), tp('cosy', 'sweat-block', 'Colour-block sweatshirt', { sleeve: 'long', hem: 'hip', fab: 'fleece', fit: 1.12, stripe: 'yoke', sleeveCol: 'b', trim: true, cuff: true }),
  tp('casual', 'flannel', 'Flannel shirt', { sleeve: 'long', hem: 'long', neck: 'collar', closure: 'buttons', pat: 'check', pocket: 'patch2', fab: 'cotton', cuff: true, fit: 1.08 }), tp('casual', 'denim-shirt', 'Denim shirt', { sleeve: 'long', hem: 'hip', neck: 'collar', closure: 'buttons', fab: 'denim', pocket: 'patch2', cuff: true }),
  tp('smart', 'oxford', 'Oxford shirt', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'buttons', cuff: true, collarCol: 'a' }), tp('smart', 'dress-shirt', 'Dress shirt', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'buttons', cuff: true, collarCol: 'a', fit: 0.98 }),
  tp('smart', 'shirt-short', 'Short-sleeve shirt', { sleeve: 'short', hem: 'tuck', neck: 'collar', closure: 'buttons', collarCol: 'a' }), tp('smart', 'shirt-check', 'Check shirt', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'buttons', pat: 'check', cuff: true }),
  tp('smart', 'shirt-pin', 'Pinstripe shirt', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'buttons', pat: 'pin', cuff: true }), tp('smart', 'blouse', 'Blouse', { sleeve: 'three', hem: 'tuck', neck: 'v', fit: 1.04 }),
  tp('smart', 'blouse-bow', 'Collared blouse', { sleeve: 'short', hem: 'tuck', neck: 'collar', closure: 'buttons', collarCol: 'a', fit: 1.02 }), tp('smart', 'mandarin', 'Mandarin-collar shirt', { sleeve: 'long', hem: 'long', neck: 'mandarin', closure: 'buttons', cuff: true }),
  tp('work', 'work-shirt', 'Work shirt', { sleeve: 'short', hem: 'tuck', neck: 'collar', closure: 'buttons', pocket: 'patch2', collarCol: 'a', patch: 'sponsor' }), tp('work', 'work-long', 'Long work shirt', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'buttons', pocket: 'patch2', cuff: true, fab: 'canvas' }),
  tp('work', 'crew-polo', 'Team polo', { sleeve: 'short', hem: 'hip', neck: 'collar', closure: 'buttons', collarCol: 'b', patch: 'sponsor', stripe: 'sleeve', trim: true }), tp('work', 'work-jacket', 'Work jacket', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'zip', pocket: 'flap', epaulette: true, cuff: true, fab: 'canvas', collarCol: 'a', belt: true }),
  tp('work', 'coverall', 'Coverall', { sleeve: 'long', hem: 'tuck', neck: 'collar', closure: 'zip', pocket: 'patch2', cuff: true, fab: 'canvas', collarCol: 'a', fit: 1.08, patch: 'sponsor' }), tp('work', 'fleece', 'Engineer fleece', { sleeve: 'long', hem: 'hip', neck: 'zip', fab: 'fleece', closure: 'zip', pocket: 'zip2', patch: 'left', trim: true, fit: 1.1 }),
  tp('work', 'labcoat-tee', 'Lab scrubs', { sleeve: 'short', hem: 'hip', neck: 'v', pocket: 'chest', trim: true }), tp('race', 'race-top', 'Race suit top', { sleeve: 'long', hem: 'tuck', neck: 'mandarin', closure: 'zip', stripe: 'block', sleeveCol: 'a', patch: 'sponsor', cuff: true, fab: 'nylon', elbow: true }),
  tp('race', 'race-top2', 'Race suit, sleeve stripe', { sleeve: 'long', hem: 'tuck', neck: 'mandarin', closure: 'zip', stripe: 'sleeve', patch: 'sponsor', cuff: true, fab: 'nylon', pocket: 'chest' }), tp('race', 'pit-top', 'Pit crew top', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', stripe: 'yoke', sleeveCol: 'a', patch: 'sponsor', fab: 'nylon', trim: true, cuff: true }),
  tp('race', 'team-tee', 'Team tee', { sleeve: 'short', hem: 'hip', stripe: 'sleeve', patch: 'sponsor' }), tp('sport', 'jersey', 'Jersey', { sleeve: 'short', hem: 'hip', stripe: 'block', neck: 'v', fab: 'nylon' }), tp('sport', 'track-top', 'Track top', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', stripe: 'side', fab: 'nylon', trim: true, cuff: true }),
  tp('sport', 'sport-tank', 'Sport tank', { sleeve: 'none', hem: 'hip', neck: 'scoop', stripe: 'side', fab: 'nylon' }),
];
export const OUTERS: Garment[] = [
  ot('casual', 'bomber', 'Bomber jacket', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', fab: 'nylon', open: true, trim: true, cuff: true, pocket: 'zip2', fit: 1.12 }), ot('casual', 'denim-jacket', 'Denim jacket', { sleeve: 'long', hem: 'hip', neck: 'collar', closure: 'buttons', fab: 'denim', open: true, pocket: 'patch2', cuff: true, collarCol: 'a', fit: 1.08 }),
  ot('casual', 'leather', 'Leather jacket', { sleeve: 'long', hem: 'hip', neck: 'collar', fab: 'leather', open: true, pocket: 'zip2', collarCol: 'a', fit: 1.06, cuff: true }), ot('smart', 'blazer', 'Blazer', { sleeve: 'long', hem: 'hip', neck: 'lapel', fab: 'suit', open: true, elbow: true, pocket: 'flap', fit: 1.02 }),
  ot('smart', 'suit-jacket', 'Suit jacket', { sleeve: 'long', hem: 'hip', neck: 'lapel', fab: 'suit', open: true, pocket: 'chest', fit: 1.0, stripe: undefined }), ot('smart', 'pinstripe-jacket', 'Pinstripe jacket', { sleeve: 'long', hem: 'hip', neck: 'lapel', fab: 'suit', open: true, pat: 'pin', pocket: 'flap' }),
  ot('smart', 'trench', 'Trench coat', { sleeve: 'long', hem: 'long', neck: 'lapel', closure: 'buttons', fab: 'cotton', fit: 1.1, tail: -0.43, cuff: true, collarCol: 'a', open: true }), ot('cosy', 'parka', 'Parka', { sleeve: 'long', hem: 'long', neck: 'hood', closure: 'zip', fab: 'canvas', fit: 1.2, pocket: 'flap', hoodCol: 'a', open: false, tail: -0.35 }),
  ot('cosy', 'puffer', 'Puffer jacket', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', fab: 'nylon', fit: 1.22, stripe: 'quilt', cuff: true, trim: true }), ot('cosy', 'puffer-hood', 'Hooded puffer', { sleeve: 'long', hem: 'long', neck: 'hood', closure: 'zip', fab: 'nylon', fit: 1.22, stripe: 'quilt', hoodCol: 'a', cuff: true }),
  ot('sport', 'varsity', 'Varsity jacket', { sleeve: 'long', hem: 'hip', neck: 'crew', closure: 'buttons', fab: 'knit', sleeveCol: 'b', trim: true, cuff: true, open: true, fit: 1.1, patch: 'left' }), ot('sport', 'windbreaker', 'Windbreaker', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', fab: 'nylon', stripe: 'block', fit: 1.14, cuff: true }),
  ot('cosy', 'cardigan', 'Cardigan', { sleeve: 'long', hem: 'long', neck: 'v', fab: 'knit', open: true, fit: 1.1, trim: true, cuff: true, pocket: 'patch2' }), ot('cosy', 'overshirt', 'Overshirt', { sleeve: 'long', hem: 'long', neck: 'collar', closure: 'buttons', open: true, pocket: 'patch2', fab: 'canvas', fit: 1.12, collarCol: 'a', cuff: true }),
  ot('work', 'labcoat', 'Lab coat', { sleeve: 'long', hem: 'long', neck: 'collar', closure: 'buttons', pocket: 'patch2', cuff: true, fit: 1.1, tail: -0.4, collarCol: 'a', fab: 'cotton' }), ot('work', 'hivis', 'Safety jacket', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', stripe: 'chest', fab: 'nylon', fit: 1.14, pocket: 'chest' }),
  ot('race', 'team-jacket', 'Team jacket', { sleeve: 'long', hem: 'hip', neck: 'zip', closure: 'zip', stripe: 'block', patch: 'sponsor', fab: 'nylon', trim: true, cuff: true, fit: 1.1 }), ot('race', 'paddock-coat', 'Paddock coat', { sleeve: 'long', hem: 'long', neck: 'hood', closure: 'zip', stripe: 'sleeve', fab: 'nylon', patch: 'sponsor', hoodCol: 'b', fit: 1.18, tail: -0.32 }),
  ot('smart', 'waistcoat', 'Waistcoat', { sleeve: 'none', hem: 'hip', neck: 'v', fab: 'suit', closure: 'buttons', pocket: 'flap', body: 'b' }), ot('cosy', 'gilet', 'Padded gilet', { sleeve: 'none', hem: 'hip', neck: 'zip', closure: 'zip', fab: 'nylon', stripe: 'quilt', fit: 1.12 }),
];
export const BOTTOMS: Garment[] = [
  bt('casual', 'jeans', 'Jeans', { len: 'full', fab: 'denim', belt: true, pocket: 'jeans', stitch: true, fit: 1.0 }), bt('casual', 'jeans-slim', 'Slim jeans', { len: 'full', fab: 'denim', belt: true, pocket: 'jeans', stitch: true, fit: 0.9 }), bt('casual', 'jeans-wide', 'Wide-leg jeans', { len: 'full', fab: 'denim', belt: true, pocket: 'jeans', stitch: true, fit: 1.3 }),
  bt('casual', 'jeans-cuff', 'Cuffed jeans', { len: 'full', fab: 'denim', belt: true, pocket: 'jeans', stitch: true, cuff: true }), bt('casual', 'jean-shorts', 'Denim shorts', { len: 'shorts', fab: 'denim', belt: true, pocket: 'jeans', stitch: true, fit: 1.08 }), bt('casual', 'jean-capri', 'Cropped jeans', { len: 'capri', fab: 'denim', belt: true, pocket: 'jeans', stitch: true }),
  bt('smart', 'chinos', 'Chinos', { len: 'full', belt: true, pocket: 'zip', fit: 0.98 }), bt('smart', 'chino-shorts', 'Chino shorts', { len: 'bermuda', belt: true, pocket: 'zip' }), bt('smart', 'slacks', 'Suit trousers', { len: 'full', fab: 'suit', belt: true, pocket: 'pleat', fit: 1.02 }),
  bt('smart', 'slacks-pin', 'Pinstripe trousers', { len: 'full', fab: 'suit', belt: true, pocket: 'pleat', pat: 'pin' }), bt('smart', 'check-trousers', 'Check trousers', { len: 'full', belt: true, pat: 'check', pocket: 'pleat' }), bt('smart', 'culottes', 'Culottes', { len: 'capri', fit: 1.32, belt: true }),
  bt('casual', 'cargo', 'Cargo trousers', { len: 'full', fab: 'canvas', belt: true, pocket: 'cargo', fit: 1.12 }), bt('casual', 'cargo-shorts', 'Cargo shorts', { len: 'bermuda', fab: 'canvas', belt: true, pocket: 'cargo', fit: 1.14 }), bt('casual', 'camo', 'Camo trousers', { len: 'full', pat: 'camo', belt: true, pocket: 'cargo', fit: 1.1 }),
  bt('cosy', 'joggers', 'Joggers', { len: 'full', fab: 'fleece', elastic: true, cuff: true, fit: 1.08 }), bt('cosy', 'sweatpants', 'Sweatpants', { len: 'full', fab: 'fleece', elastic: true, fit: 1.12 }), bt('cosy', 'lounge-shorts', 'Lounge shorts', { len: 'shorts', fab: 'fleece', elastic: true, fit: 1.12 }),
  bt('cosy', 'leggings', 'Leggings', { len: 'full', fab: 'knit', elastic: true, fit: 0.88 }), bt('cosy', 'leggings-capri', 'Capri leggings', { len: 'capri', fab: 'knit', elastic: true, fit: 0.88 }), bt('sport', 'track-pants', 'Track pants', { len: 'full', fab: 'nylon', elastic: true, stripe: 'side', cuff: true }),
  bt('sport', 'sport-shorts', 'Sport shorts', { len: 'shorts', fab: 'nylon', elastic: true, stripe: 'side', fit: 1.12 }), bt('sport', 'cycle-shorts', 'Cycling shorts', { len: 'shorts', fab: 'nylon', elastic: true, fit: 0.9, hemTrim: true }),
  bt('work', 'work-trousers', 'Work trousers', { len: 'full', fab: 'canvas', belt: true, pocket: 'cargo', knee: true, body: 'b' }), bt('work', 'coverall-legs', 'Coverall legs', { len: 'full', fab: 'canvas', belt: true, knee: true, fit: 1.08 }), bt('work', 'dungarees', 'Dungarees', { len: 'full', fab: 'denim', bib: true, fit: 1.04, stitch: true }),
  bt('work', 'overalls-short', 'Short dungarees', { len: 'bermuda', fab: 'denim', bib: true, stitch: true }), bt('race', 'race-legs', 'Race suit legs', { len: 'full', fab: 'nylon', belt: true, knee: true, stripe: 'side', fit: 1.0 }), bt('race', 'pit-pants', 'Pit crew trousers', { len: 'full', fab: 'nylon', belt: true, knee: true, pocket: 'cargo', stripe: 'double' }),
  sk('casual', 'skirt-mini', 'Mini skirt', { hem: 0.2, flare: 0.05 }), sk('casual', 'skirt-a', 'A-line skirt', { hem: 0.33, flare: 0.065 }), sk('smart', 'skirt-midi', 'Midi skirt', { hem: 0.55, flare: 0.07, trim: true }), sk('smart', 'skirt-pencil', 'Pencil skirt', { hem: 0.4, flare: 0.0, fab: 'suit' }),
  sk('casual', 'skirt-pleat', 'Pleated skirt', { hem: 0.3, flare: 0.075, pleats: true }), sk('smart', 'skirt-tights', 'Skirt and tights', { hem: 0.27, flare: 0.055, legs: 'tights' }), sk('cosy', 'skirt-long', 'Long skirt', { hem: 0.74, flare: 0.09, stripe: true }), sk('sport', 'skort', 'Tennis skirt', { hem: 0.19, flare: 0.055, pleats: true, stripe: true }),
];
export const SHOES: Garment[] = [
  sh('casual', 'sneaker', 'Sneakers', { h: 'low' }), sh('casual', 'sneaker-hi', 'High-tops', { h: 'ankle', hgt: 1.25 }), sh('sport', 'runner', 'Runners', { h: 'low', len: 1.06, w: 1.02 }), sh('casual', 'canvas', 'Canvas shoes', { h: 'low', soleDark: false }),
  sh('smart', 'oxford-shoe', 'Dress shoes', { h: 'low', len: 1.04, w: 0.94, soleDark: true }), sh('smart', 'loafer', 'Loafers', { h: 'low', w: 0.96, soleDark: true }), sh('smart', 'chelsea', 'Chelsea boots', { h: 'ankle', hgt: 1.15, w: 0.97, soleDark: true }),
  sh('casual', 'boot', 'Ankle boots', { h: 'ankle', hgt: 1.2, soleDark: true }), sh('work', 'work-boot', 'Work boots', { h: 'ankle', hgt: 1.3, w: 1.1, len: 1.05, soleDark: true }), sh('cosy', 'hiking', 'Hiking boots', { h: 'ankle', hgt: 1.35, w: 1.12, len: 1.04 }),
  sh('cosy', 'tall-boot', 'Tall boots', { h: 'high', hgt: 1.1, soleDark: true }), sh('smart', 'knee-boot', 'Knee boots', { h: 'knee', hgt: 1.05, w: 0.96, soleDark: true }), sh('race', 'race-boot', 'Racing boots', { h: 'ankle', hgt: 1.18, w: 0.96 }),
  sh('race', 'pit-boot', 'Pit boots', { h: 'high', hgt: 1.2, w: 1.06, soleDark: true }), sh('cosy', 'slipper', 'Slippers', { h: 'low', hgt: 0.8, w: 1.04, len: 0.96 }), sh('casual', 'sandal', 'Sandals', { h: 'low', hgt: 0.55, w: 0.98 }),
];
const mk1 = (id: string, name: string, style: Style, f: (p: Pal) => Piece): Garment => G('extra', style, id, name, f);
const sc = (n: number) => (p: Pal): Piece => ({ ops: [], scarf: p.a, fit: n });
export const EXTRAS: Garment[] = [
  mk1('scarf', 'Scarf', 'cosy', sc(1)),
  mk1('tie', 'Tie', 'smart', extra((p) => ({ ops: [{ z: 'torso', k: 'poly', pts: [[-3.4, 0.5], [3.4, 0.5], [2.6, 0.46], [-2.6, 0.46]], col: p.a }, { z: 'torso', k: 'poly', pts: [[-2.6, 0.46], [2.6, 0.46], [4.2, 0.22], [0, 0.17], [-4.2, 0.22]], col: p.a }, { z: 'torso', k: 'band', y0: 0.3, y1: 0.33, col: p.b, az: 0, hw: 3.4 }] }))),
  mk1('bowtie', 'Bow tie', 'smart', extra((p) => ({ ops: [{ z: 'torso', k: 'poly', pts: [[0, 0.495], [-9, 0.52], [-9, 0.47]], col: p.a }, { z: 'torso', k: 'poly', pts: [[0, 0.495], [9, 0.52], [9, 0.47]], col: p.a }, { z: 'torso', k: 'band', y0: 0.482, y1: 0.508, col: dark(p.a, 0.2), az: 0, hw: 2 }] }))),
  mk1('lanyard', 'Staff lanyard', 'work', extra((p) => ({ ops: [{ z: 'torso', k: 'poly', pts: [[-12, 0.53], [-8, 0.53], [0, 0.27], [8, 0.53], [12, 0.53], [3, 0.24], [-3, 0.24]], col: p.a }, { z: 'torso', k: 'band', y0: 0.17, y1: 0.25, col: '#f2f0ea', az: 0, hw: 5 }, { z: 'torso', k: 'band', y0: 0.2, y1: 0.24, col: p.c, az: 0, hw: 4 }] }))),
  mk1('braces', 'Braces', 'smart', extra((p) => ({ ops: [...both((s) => [{ z: 'torso', k: 'band', y0: WAIST, y1: 0.5, col: p.a, az: s * 20, hw: 4 } as Op, { z: 'torso', k: 'band', y0: WAIST, y1: WAIST + 0.03, col: dark(p.a, 0.3), az: s * 20, hw: 5 } as Op])] }))),
  mk1('wristbands', 'Wristbands', 'sport', extra((p) => ({ ops: [{ z: 'arm', k: 'band', y0: 0.5, y1: WRIST, col: p.a }] }))),
  mk1('gloves', 'Gloves', 'work', extra((p) => ({ ops: [{ z: 'arm', k: 'band', y0: 0.54, y1: WRIST, col: p.a, fab: 'leather' }], glove: p.a }))),
  mk1('necklace', 'Necklace', 'smart', extra((p) => ({ ops: [{ z: 'torso', k: 'poly', pts: [[-14, 0.535], [-12, 0.535], [0, 0.455], [12, 0.535], [14, 0.535], [0, 0.44]], col: p.c }, { z: 'torso', k: 'band', y0: 0.425, y1: 0.45, col: p.b, az: 0, hw: 2.4 }] }))),
  mk1('harness', 'Racing harness', 'race', extra((p) => ({ ops: [...both((s) => [{ z: 'torso', k: 'poly', pts: [[s * 28, 0.5], [s * 20, 0.5], [s * 4, 0.12], [s * 12, 0.12]], col: p.a } as Op]), { z: 'torso', k: 'band', y0: 0.1, y1: 0.14, col: p.c, az: 0, hw: 12 }] }))),
];
export const GARMENTS: Garment[] = [...TOPS, ...OUTERS, ...BOTTOMS, ...SHOES, ...EXTRAS];
export const garment = (slot: Slot, id: string) => GARMENTS.find((g) => g.slot === slot && g.id === id);
/** garments cut for the female frame only (skirts and feminine tops); everything else is for either body */
const FEMALE_ONLY: Record<Slot, string[]> = { top: ['cami', 'tunic', 'blouse', 'blouse-bow', 'tee-scoop', 'tee-crop'], outer: [], bottom: ['culottes', 'skirt-mini', 'skirt-a', 'skirt-midi', 'skirt-pencil', 'skirt-pleat', 'skirt-tights', 'skirt-long', 'skort'], shoes: [], extra: [] };
for (const g of GARMENTS) if (FEMALE_ONLY[g.slot].includes(g.id)) g.only = 'f';
export const inSlot = (slot: Slot, sex?: Sex) => GARMENTS.filter((g) => g.slot === slot && (!sex || !g.only || g.only === sex));
/** what a male frame wears in place of each female-only garment (same colourway, closest equivalent) */
const MALE_SWAP: Record<string, Record<string, string>> = { top: { cami: 'tank', tunic: 'tee-long', blouse: 'oxford', 'blouse-bow': 'dress-shirt', 'tee-scoop': 'tee-v', 'tee-crop': 'tee' }, bottom: { culottes: 'chinos', 'skirt-mini': 'chino-shorts', 'skirt-a': 'chinos', 'skirt-midi': 'chinos', 'skirt-pencil': 'slacks', 'skirt-pleat': 'chinos', 'skirt-tights': 'slacks', 'skirt-long': 'chinos', skort: 'sport-shorts' } };
/** the clothes made legal for a body: for a male frame the skirts and feminine cuts become their nearest trousers and tops */
export function wearFor(w: Wear, sex: Sex): Wear {
  if (sex === 'f') return w; const out = { ...w };
  for (const slot of ['top', 'bottom'] as const) { const [id, pid] = w[slot].split('.'), to = MALE_SWAP[slot][id]; if (to) out[slot] = `${to}.${pid}`; }
  return out;
}

// ---------- what a character wears: one garment and colourway per slot, '' for nothing
export interface Wear { top: string; outer: string; bottom: string; shoes: string; extra: string }
export const SLOTS: Slot[] = ['top', 'outer', 'bottom', 'shoes', 'extra'];
/** "id.palette" for each slot */
const ref = (id: string, pal: string) => (id ? `${id}.${pal}` : '');
export const wear = (top: string, outer: string, bottom: string, shoes: string, ex = ''): Wear => ({ top, outer, bottom, shoes, extra: ex });
export const DEFAULT_WEAR: Wear = wear('work-jacket.mech', '', 'work-trousers.mech', 'work-boot.black');
/** palette for a "mech" colourway (the original blue work clothes); the other ids are in PALS */
export const MECH: Pal = P('mech', 'Mechanic blue', '#3f6f9a', '#2b3d58', '#e8b73a');
export const palOf = (id: string) => (id === 'mech' ? MECH : pal(id));
export function parseRef(s: string, slot: Slot): { g: Garment; p: Pal } | null { if (!s) return null; const [id, pid] = s.split('.'), g = garment(slot, id), p = palOf(pid ?? ''); return g && p ? { g, p } : null; }
export function readWear(x: unknown): Wear {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>, out = { ...DEFAULT_WEAR }, any = SLOTS.some((s) => typeof o[s] === 'string');
  if (!any) return out;
  for (const s of SLOTS) { const v = o[s]; out[s] = typeof v === 'string' && (v === '' ? s === 'outer' || s === 'extra' : parseRef(v, s)) ? v : s === 'top' ? DEFAULT_WEAR.top : s === 'bottom' ? DEFAULT_WEAR.bottom : s === 'shoes' ? DEFAULT_WEAR.shoes : ''; }
  return out;
}
/** the same clothes in the colours a mechanic's look asks for (staff palettes) */
export function workWear(suit: string, suitD: string, hi: string): { w: Wear; custom: Pal } { return { w: DEFAULT_WEAR, custom: { id: 'mech', name: 'Staff', a: suit, b: suitD, c: hi } }; }

// ---------- composing the outfit
export interface Dressed {
  torso: Op[]; arm: Op[]; leg: Op[]; skirt: Skirt | null; tail: Skirt | null; skirtCol: string; belt: { col: string } | null; neck: string; hood: string | null; scarf: string | null; pad: string; glove: string | null;
  shoe: Shoe; fit: { chest: number; arm: number; leg: number; hips: number }; sleeve: number;
  /** the same outfit split in layers: `inner` is everything painted on the skin (tops, trousers, shoes), `outer` is the jacket or coat that is made as a separate shell over it (hem and sleeve reach from the garment itself) */
  inner: { torso: Op[]; arm: Op[]; leg: Op[] }; outer: { on: boolean; torso: Op[]; arm: Op[]; hem: number; sleeve: number; fit: number }; legHem: number; hem: number; bottomTucked: boolean; topTucked: boolean; mainCol: string; legsCovered: boolean;
}
const BELT_COL = '#2a2d38';
export function compose(w: Wear, custom?: Pal): Dressed {
  const pick = (s: Slot) => { const r = w[s]; if (!r) return null; const [id, pid] = r.split('.'), g = garment(s, id); if (!g) return null; const p = pid === 'mech' && custom ? custom : palOf(pid); return p ? { g, p } : null; };
  const t = pick('top'), o = pick('outer'), b = pick('bottom'), s = pick('shoes'), e = pick('extra');
  const top = t ? t.g.make(t.p) : null, bot = b ? b.g.make(b.p) : null, out = o ? o.g.make(o.p, top ? t!.p.a : undefined) : null, sho = s ? s.g.make(s.p) : null, ex = e ? e.g.make(e.p) : null;
  const torso: Op[] = [], arm: Op[] = [], leg: Op[] = [], add = (ops: Op[]) => { for (const q of ops) (q.z === 'torso' ? torso : q.z === 'arm' ? arm : q.z === 'leg' ? leg : []).push(q); };
  // order on the torso: skin, then a tucked top goes under the trousers, an untucked top over them, dungarees over everything but the outer layer
  if (top?.tucked) { add(top.ops); if (bot) add(bot.ops); } else { if (bot && !bot.over) add(bot.ops); if (top) add(top.ops); if (bot?.over) add(bot.ops); }
  const inner = { torso: [...torso], arm: [...arm], leg: [...leg] }, outer = { on: !!out, torso: [] as Op[], arm: [] as Op[], hem: out?.hem ?? 0, sleeve: out?.sleeve ?? 0, fit: out?.fit ?? 1 };
  for (const q of out?.ops ?? []) { if (q.z === 'torso') outer.torso.push(q); else if (q.z === 'arm') outer.arm.push(q); }
  if (out) add(out.ops);
  if (bot && !top?.tucked && bot.over) { /* already added */ }
  if (sho) add(sho.ops); if (ex) add(ex.ops);
  for (const q of [...(sho?.ops ?? []), ...(ex?.ops ?? [])]) (q.z === 'torso' ? inner.torso : q.z === 'arm' ? inner.arm : q.z === 'leg' ? inner.leg : []).push(q);
  const outHem = out?.hem ?? -9, hemTop = top?.hem ?? 0.075, covered = Math.min(outHem > -9 ? outHem : 9, hemTop);
  const beltAt = 0.065, beltHidden = !bot?.loops || (out ? out.hem! > 0.0 : false) || (top && !top.tucked && top.hem! < beltAt) || false;
  return {
    torso, arm, leg, skirt: bot?.skirt ?? null, tail: out?.tail ?? null, skirtCol: b ? b.p.a : '#444', belt: beltHidden ? null : { col: BELT_COL }, neck: (out?.neck ?? top?.neck) ?? SKIN, hood: out?.hood ?? top?.hood ?? null, scarf: ex?.scarf ?? null,
    pad: out ? out.pad ?? SKIN : top?.pad ?? SKIN, glove: ex?.glove ?? null, shoe: sho?.shoe ?? { col: '#1d1b26', sole: '#d9d2c4', h: 'low', w: 1, hgt: 1, len: 1 },
    fit: { chest: Math.max(out?.fit ?? 1, top?.fit ?? 1), arm: Math.max(out?.fit ?? 1, top?.fit ?? 1), leg: bot?.fit ?? 1, hips: Math.max(bot?.fit ?? 1, top && !top.tucked && top.hem! < 0 ? top.fit ?? 1 : 1) },
    inner, outer, sleeve: Math.max(out?.sleeve ?? 0, top?.sleeve ?? 0), legHem: Math.max(bot?.legHem ?? 0, 0), hem: covered, bottomTucked: !!top?.tucked, topTucked: !!top?.tucked, mainCol: (out ?? top)?.ops[0] && ((out ?? top)!.ops[0] as { col: string }).col || '#888', legsCovered: !!bot && (bot.legHem ?? 0) >= LEG.full - 0.01,
  };
}
void ref;

// ---------- outfits: ready-made, each a believable combination
export interface Outfit { name: string; style: Style; wear: Wear; sex?: Sex }
const O = (name: string, style: Style, top: string, outer: string, bottom: string, shoes: string, ex = ''): Outfit => ({ name, style, wear: wear(top, outer, bottom, shoes, ex) });
/** a skirt or dress outfit is for the female frame; its trouser counterpart (same name) is for the male frame */
const F = (...a: Parameters<typeof O>): Outfit => ({ ...O(...a), sex: 'f' }), M = (...a: Parameters<typeof O>): Outfit => ({ ...O(...a), sex: 'm' });
export const OUTFITS_PRESET: Outfit[] = [
  O('Mechanic', 'work', 'work-jacket.mech', '', 'work-trousers.mech', 'work-boot.black'), O('Pit crew', 'race', 'pit-top.t-red', '', 'pit-pants.t-graphite', 'pit-boot.black'), O('Pit crew blue', 'race', 'pit-top.t-blue', '', 'pit-pants.navy', 'pit-boot.black'),
  O('Race suit, red', 'race', 'race-top.t-red', '', 'race-legs.t-red', 'race-boot.t-red', 'harness.black'), O('Race suit, blue', 'race', 'race-top.t-blue', '', 'race-legs.t-blue', 'race-boot.white'), O('Race suit, lime', 'race', 'race-top.t-lime', '', 'race-legs.t-lime', 'race-boot.black'),
  O('Race suit, gold', 'race', 'race-top2.t-gold', '', 'race-legs.t-gold', 'race-boot.black'), O('Race suit, violet', 'race', 'race-top.t-violet', '', 'race-legs.t-violet', 'race-boot.t-violet'), O('Race suit, graphite', 'race', 'race-top2.t-graphite', '', 'race-legs.t-graphite', 'race-boot.black'),
  O('Race suit, emerald', 'race', 'race-top.t-emerald', '', 'race-legs.t-emerald', 'race-boot.white'), O('Team casual', 'race', 'team-tee.t-blue', 'team-jacket.t-graphite', 'jeans-slim.black', 'sneaker.white'), O('Paddock day', 'race', 'crew-polo.t-red', 'paddock-coat.black', 'chinos.charcoal', 'boot.black'),
  O('Engineer', 'work', 'fleece.navy', '', 'work-trousers.charcoal', 'work-boot.brown', 'lanyard.t-red'), O('Lab day', 'work', 'shirt-short.white', 'labcoat.white', 'slacks.navy', 'oxford-shoe.black', 'lanyard.t-blue'), O('Workshop', 'work', 'work-shirt.olive', '', 'dungarees.denim', 'work-boot.tan', 'gloves.brown'),
  O('Garage coverall', 'work', 'coverall.rust', '', 'coverall-legs.rust', 'work-boot.black'), O('Hi-vis walkround', 'work', 'work-long.grey', 'hivis.orange', 'work-trousers.charcoal', 'work-boot.black'), O('Business suit', 'smart', 'dress-shirt.white', 'suit-jacket.charcoal', 'slacks.charcoal', 'oxford-shoe.black', 'tie.burgundy'),
  O('Navy suit', 'smart', 'dress-shirt.sky', 'suit-jacket.navy', 'slacks.navy', 'oxford-shoe.brown', 'tie.t-red'), O('Pinstripe suit', 'smart', 'dress-shirt.white', 'pinstripe-jacket.grey', 'slacks-pin.grey', 'oxford-shoe.black', 'tie.navy'), O('Sponsor meeting', 'smart', 'oxford.cream', 'blazer.navy', 'chinos.khaki', 'loafer.brown'),
  O('Dinner jacket', 'smart', 'dress-shirt.white', 'suit-jacket.black', 'slacks.black', 'oxford-shoe.black', 'bowtie.black'), O('Waistcoat and shirt', 'smart', 'oxford.white', 'waistcoat.charcoal', 'slacks.charcoal', 'oxford-shoe.black', 'tie.mustard'), O('Smart casual', 'smart', 'polo.navy', 'blazer.charcoal', 'chinos.tan', 'loafer.black'),
  F('Press day', 'smart', 'blouse.cream', 'blazer.burgundy', 'skirt-pencil.charcoal', 'chelsea.black', 'necklace.mustard'), M('Press day', 'smart', 'oxford.cream', 'blazer.burgundy', 'slacks.charcoal', 'chelsea.black'), F('Office', 'smart', 'blouse-bow.white', 'suit-jacket.navy', 'skirt-pencil.navy', 'oxford-shoe.black'), M('Office', 'smart', 'dress-shirt.white', 'suit-jacket.navy', 'slacks.navy', 'loafer.black', 'tie.t-red'), F('Gala', 'smart', 'cami.plum', '', 'skirt-long.plum', 'sandal.black', 'necklace.cream'),
  F('Skirt suit', 'smart', 'blouse.white', 'suit-jacket.charcoal', 'skirt-pencil.charcoal', 'chelsea.black', 'necklace.cream'), F('Sponsor lunch', 'smart', 'blouse.sky', 'blazer.navy', 'skirt-midi.khaki', 'loafer.brown'), F('Smart skirt and tights', 'smart', 'turtle.black', 'blazer.grey', 'skirt-tights.black', 'chelsea.black'), F('Evening', 'smart', 'cami.black', 'blazer.black', 'skirt-pencil.black', 'sandal.black', 'necklace.mustard'),
  O('Weekend', 'casual', 'tee-hoops.white', 'denim-jacket.denim', 'jeans.denim', 'sneaker.white'), O('Bomber day', 'casual', 'tee.white', 'bomber.olive', 'jeans-slim.black', 'sneaker-hi.black'), O('Leather night', 'casual', 'tee.black', 'leather.black', 'jeans-slim.black', 'boot.black'),
  O('Denim on denim', 'casual', 'denim-shirt.sky', '', 'jeans.denim', 'boot.brown'), O('Flannel', 'casual', 'flannel.red', '', 'jeans.denim', 'hiking.brown'), O('Summer', 'casual', 'tee-v.mint', '', 'chino-shorts.khaki', 'sandal.brown'),
  O('Beach', 'casual', 'tank.white', '', 'jean-shorts.sky', 'sandal.tan'), F('Sundress-ish', 'casual', 'tee-scoop.pink', '', 'skirt-a.denim', 'canvas.white'), F('Picnic', 'casual', 'tee-stripe.navy', '', 'skirt-pleat.cream', 'canvas.white'), M('Picnic', 'casual', 'tee-stripe.navy', '', 'chinos.cream', 'canvas.white'),
  F('Denim skirt day', 'casual', 'tee.white', 'denim-jacket.sky', 'skirt-mini.denim', 'sneaker.white'), F('Cafe', 'casual', 'tee-hoops.white', 'cardigan.rust', 'skirt-a.black', 'boot.brown'), F('Festival skirt', 'casual', 'tee-crop.orange', '', 'skirt-mini.black', 'sneaker-hi.white'), F('Flowing', 'casual', 'tunic.mint', '', 'skirt-long.cream', 'sandal.tan'),
  O('Cargo day', 'casual', 'tee-long.charcoal', 'overshirt.olive', 'cargo.khaki', 'hiking.tan'), O('Festival', 'casual', 'tee-big.orange', 'windbreaker.t-blue', 'cargo-shorts.black', 'sneaker-hi.white'), O('Cosy hoodie', 'cosy', 'hoodie.grey', '', 'joggers.charcoal', 'sneaker.white'),
  F('Cosy skirt', 'cosy', 'sweater.cream', 'cardigan.mustard', 'skirt-pleat.charcoal', 'tall-boot.brown', 'scarf.rust'), F('Winter skirt', 'cosy', 'turtle.burgundy', 'puffer.navy', 'skirt-tights.black', 'tall-boot.black', 'scarf.cream'), F('Varsity pleats', 'sport', 'tee.white', 'varsity.navy', 'skirt-pleat.grey', 'sneaker.white'),
  O('Zip-up', 'cosy', 'hoodie-zip.navy', '', 'sweatpants.grey', 'runner.black'), O('Knit and cardigan', 'cosy', 'tee.cream', 'cardigan.mustard', 'jeans.denim', 'boot.brown', 'scarf.rust'), O('Winter', 'cosy', 'sweater.cream', 'puffer.navy', 'jeans.denim', 'hiking.brown', 'scarf.red'),
  O('Parka and scarf', 'cosy', 'turtle.burgundy', 'parka.olive', 'chinos.charcoal', 'boot.black', 'scarf.cream'), O('Snow day', 'cosy', 'sweater-stripe.white', 'puffer-hood.red', 'leggings.black', 'tall-boot.black', 'scarf.navy'), O('Lounging', 'cosy', 'sweatshirt.lavender', '', 'lounge-shorts.grey', 'slipper.cream'),
  O('Trench and boots', 'smart', 'turtle.black', 'trench.tan', 'slacks.black', 'knee-boot.black'), O('Rainy day', 'cosy', 'sweater-v.forest', 'trench.khaki', 'jeans.black', 'tall-boot.brown', 'scarf.mustard'), O('Varsity', 'sport', 'tee.white', 'varsity.navy', 'jeans.black', 'sneaker.white'),
  O('Gym', 'sport', 'sport-tank.t-graphite', '', 'sport-shorts.black', 'runner.t-lime', 'wristbands.t-lime'), O('Run club', 'sport', 'jersey.t-blue', '', 'cycle-shorts.black', 'runner.white', 'wristbands.t-blue'), O('Tracksuit', 'sport', 'track-top.navy', '', 'track-pants.navy', 'sneaker.white'),
  F('Tennis', 'sport', 'polo.white', '', 'skort.white', 'canvas.white'), M('Tennis', 'sport', 'polo.white', '', 'sport-shorts.white', 'canvas.white'), O('Windbreaker', 'sport', 'tee.grey', 'windbreaker.t-red', 'track-pants.black', 'runner.white'),
];
/** the ready-made outfits for a body: the ones cut for it and the ones for either */
export const outfitsFor = (sex: Sex): Outfit[] => OUTFITS_PRESET.filter((o) => !o.sex || o.sex === sex);
export const STYLES: Style[] = ['work', 'race', 'smart', 'casual', 'cosy', 'sport'];
export const STYLE_NAME: Record<Style, string> = { work: 'Work', race: 'Racing', smart: 'Smart', casual: 'Casual', cosy: 'Cosy', sport: 'Sport' };
/** a coherent random outfit: pick a style, then a garment of that style (or any) for each slot */
export function randomWear(rnd: () => number = Math.random, sex?: Sex): Wear {
  const style = STYLES[Math.floor(rnd() * STYLES.length)], pickG = (slot: Slot) => { const l = inSlot(slot, sex).filter((g) => g.style === style), a = l.length ? l : inSlot(slot, sex); return a[Math.floor(rnd() * a.length)]; };
  const pp = () => PALS[Math.floor(rnd() * (style === 'race' ? PALS.length : 24)) + (style === 'race' ? 0 : 0)], t = pickG('top'), b = pickG('bottom'), s = pickG('shoes');
  const pal2 = style === 'race' ? PALS[24 + Math.floor(rnd() * 8)] : pp(), neutral = PALS[Math.floor(rnd() * 12)];
  const o = rnd() < 0.4 ? pickG('outer') : null, e = rnd() < 0.3 ? pickG('extra') : null;
  return wear(`${t.id}.${pal2.id}`, o ? `${o.id}.${(style === 'race' ? PALS[24 + Math.floor(rnd() * 8)] : pp()).id}` : '', `${b.id}.${style === 'race' ? pal2.id : neutral.id}`, `${s.id}.${PALS[Math.floor(rnd() * 12)].id}`, e ? `${e.id}.${pp().id}` : '');
}
