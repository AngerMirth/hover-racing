/**
 * Everything that can go in the home. Floor items occupy a shape of 1 m cells (`cells`, in the item's own frame: u along its width from the left, v from its back toward its front),
 * so a 2-seater is two cells, a double bed four and an L-shaped sofa four in an L. Items marked `wall` must have a wall behind every cell of their back row (v = 0). Wall items
 * (pictures, shelves) hang on the wall slots instead. Rugs sit under furniture and can be walked over.
 */
export type Tint = 'fabric' | 'wood' | 'paint' | 'metal' | 'frame';
export interface Colourway { id: string; name: string; c1: string; c2: string }
const cw = (id: string, name: string, c1: string, c2: string): Colourway => ({ id, name, c1, c2 });
export const COLOURS: Record<Tint, Colourway[]> = {
  fabric: [cw('teal', 'Teal', '#3f7f86', '#2c5d63'), cw('mustard', 'Mustard', '#d79b2b', '#b8553a'), cw('rust', 'Rust', '#b8553a', '#8c3b27'), cw('slate', 'Slate', '#6b7585', '#4a5363'), cw('cream', 'Cream', '#e8dcc2', '#c9b896'), cw('forest', 'Forest', '#3f7a52', '#2c5a3a'), cw('plum', 'Plum', '#7a4a8a', '#563466'), cw('navy', 'Navy', '#34507e', '#243958')],
  wood: [cw('oak', 'Oak', '#c9a06a', '#a8743f'), cw('walnut', 'Walnut', '#8a5a36', '#6e4a2a'), cw('birch', 'Birch', '#e3cfa6', '#c9b07c'), cw('ebony', 'Ebony', '#4a3a34', '#2f2420'), cw('cherry', 'Cherry', '#a8503a', '#823a2a'), cw('white', 'Whitewash', '#ece6da', '#cfc7b6')],
  paint: [cw('cream', 'Cream', '#efe3c8', '#d9c9a4'), cw('white', 'White', '#f4f1ea', '#d6d2c8'), cw('sage', 'Sage', '#a9c0a0', '#84a07a'), cw('sky', 'Powder blue', '#a9c6df', '#7fa3c4'), cw('char', 'Charcoal', '#4a4f5c', '#333844'), cw('brick', 'Brick', '#b8553a', '#8c3b27'), cw('mint', 'Mint', '#9fd9c4', '#6fb8a0')],
  metal: [cw('steel', 'Steel', '#aab4c4', '#7c879a'), cw('black', 'Black', '#3a3d48', '#23252e'), cw('brass', 'Brass', '#d8b04a', '#a88428'), cw('white', 'White', '#f1f1ee', '#cfcfca'), cw('red', 'Red', '#c8402f', '#962e22')],
  frame: [cw('black', 'Black', '#2a2d38', '#12151b'), cw('oak', 'Oak', '#b88a52', '#8a5f32'), cw('white', 'White', '#f1ede4', '#cfc9bb'), cw('gold', 'Gold', '#e2b13c', '#a97f1c')],
};
export type Group = 'living' | 'kitchen' | 'bedroom' | 'rugs' | 'wall';
export type Layer = 'floor' | 'rug' | 'wall';
export interface ItemDef {
  id: string; name: string; group: Group; layer: Layer; tint: Tint;
  /** floor and rug items: the cells it covers [u, v] */
  cells: [number, number][];
  /** floor items: needs a wall behind every cell of its back row */
  wall?: boolean;
  /** reaches the wall layer above it: nothing can hang behind it */
  tall?: boolean;
  /** wall items: width in wall slots */
  w?: number;
  /** price for the later money system; not charged yet */
  price: number;
}
const row = (n: number): [number, number][] => Array.from({ length: n }, (_, u) => [u, 0] as [number, number]);
const rect = (w: number, d: number): [number, number][] => { const o: [number, number][] = []; for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) o.push([u, v]); return o; };
const f = (id: string, name: string, group: Group, tint: Tint, cells: [number, number][], price: number, o: { wall?: boolean; tall?: boolean } = {}): ItemDef => ({ id, name, group, layer: 'floor', tint, cells, price, ...o });
export const ITEMS: ItemDef[] = [
  // living room
  f('sofa2', '2-seater sofa', 'living', 'fabric', row(2), 600, { wall: true }),
  f('sofa3', '3-seater sofa', 'living', 'fabric', row(3), 850, { wall: true }),
  f('sofaR', 'Corner sofa (right)', 'living', 'fabric', [...row(3), [2, 1]], 1200, { wall: true }),
  f('sofaL', 'Corner sofa (left)', 'living', 'fabric', [...row(3), [0, 1]], 1200, { wall: true }),
  f('armchair', 'Armchair', 'living', 'fabric', row(1), 350),
  f('pouf', 'Pouf', 'living', 'fabric', row(1), 90),
  f('coffee', 'Coffee table', 'living', 'wood', row(2), 220),
  f('tvunit', 'TV unit', 'living', 'wood', row(2), 480, { wall: true }),
  f('shelf1', 'Bookshelf', 'living', 'wood', row(1), 190, { wall: true, tall: true }),
  f('shelf2', 'Wide bookshelf', 'living', 'wood', row(2), 340, { wall: true, tall: true }),
  f('plant', 'Plant', 'living', 'paint', row(1), 60),
  f('flamp', 'Floor lamp', 'living', 'metal', row(1), 110),
  // kitchen and dining
  f('counter2', 'Kitchen counter (2)', 'kitchen', 'paint', row(2), 420, { wall: true }),
  f('counter3', 'Kitchen counter (3)', 'kitchen', 'paint', row(3), 600, { wall: true }),
  f('counterL', 'Corner kitchen', 'kitchen', 'paint', [...row(3), [2, 1]], 880, { wall: true }),
  f('fridge', 'Fridge', 'kitchen', 'metal', row(1), 520, { wall: true, tall: true }),
  f('dining4', 'Dining set (4)', 'kitchen', 'wood', rect(2, 2), 640),
  f('dining2', 'Dining set (2)', 'kitchen', 'wood', rect(1, 2), 360),
  // bedroom and study
  f('bed1', 'Single bed', 'bedroom', 'fabric', rect(1, 2), 420, { wall: true }),
  f('bed2', 'Double bed', 'bedroom', 'fabric', rect(2, 2), 780, { wall: true }),
  f('nightstand', 'Nightstand', 'bedroom', 'wood', row(1), 120, { wall: true }),
  f('wardrobe1', 'Wardrobe (1)', 'bedroom', 'paint', row(1), 320, { wall: true, tall: true }),
  f('wardrobe2', 'Wardrobe (2)', 'bedroom', 'paint', row(2), 560, { wall: true, tall: true }),
  f('dresser', 'Dresser', 'bedroom', 'wood', row(2), 380, { wall: true }),
  f('desk', 'Desk', 'bedroom', 'wood', row(2), 300, { wall: true }),
  f('chair', 'Desk chair', 'bedroom', 'fabric', row(1), 140),
  // rugs (under everything, walkable)
  { id: 'rugS', name: 'Rug (2 x 2)', group: 'rugs', layer: 'rug', tint: 'fabric', cells: rect(2, 2), price: 150 },
  { id: 'rugL', name: 'Rug (3 x 2)', group: 'rugs', layer: 'rug', tint: 'fabric', cells: rect(3, 2), price: 240 },
  { id: 'runner', name: 'Runner (3 x 1)', group: 'rugs', layer: 'rug', tint: 'fabric', cells: row(3), price: 110 },
  // on the wall
  { id: 'art1', name: 'Small picture', group: 'wall', layer: 'wall', tint: 'frame', cells: [], w: 1, price: 70 },
  { id: 'art2', name: 'Wide picture', group: 'wall', layer: 'wall', tint: 'frame', cells: [], w: 2, price: 130 },
  { id: 'art3', name: 'Large picture', group: 'wall', layer: 'wall', tint: 'frame', cells: [], w: 3, price: 210 },
  { id: 'mirror', name: 'Mirror', group: 'wall', layer: 'wall', tint: 'frame', cells: [], w: 1, price: 95 },
  { id: 'clock', name: 'Wall clock', group: 'wall', layer: 'wall', tint: 'metal', cells: [], w: 1, price: 55 },
  { id: 'wshelf', name: 'Wall shelf', group: 'wall', layer: 'wall', tint: 'wood', cells: [], w: 2, price: 120 },
];
export const GROUPS: { id: Group; name: string }[] = [{ id: 'living', name: 'Living' }, { id: 'kitchen', name: 'Kitchen' }, { id: 'bedroom', name: 'Bedroom' }, { id: 'rugs', name: 'Rugs' }, { id: 'wall', name: 'Walls' }];
export const def = (id: string) => ITEMS.find((d) => d.id === id);
/** width and depth of an item's footprint in cells (wall items: their width, depth 0) */
export const bounds = (d: ItemDef) => ({ w: d.layer === 'wall' ? d.w ?? 1 : Math.max(...d.cells.map((c) => c[0])) + 1, d: d.layer === 'wall' ? 0 : Math.max(...d.cells.map((c) => c[1])) + 1 });

export interface FloorStyle { id: string; name: string; c1: string; c2: string }
export const FLOORS: FloorStyle[] = [{ id: 'oak', name: 'Oak boards', c1: '#c29862', c2: '#3c2410' }, { id: 'walnut', name: 'Walnut boards', c1: '#8a5a36', c2: '#241208' }, { id: 'ash', name: 'Pale ash', c1: '#e0cfae', c2: '#5a4630' }, { id: 'grey', name: 'Grey concrete', c1: '#8b909c', c2: '#2a2d38' }, { id: 'slate', name: 'Slate tile', c1: '#4c5566', c2: '#141820' }];
export const WALLS: { id: string; name: string; c: string }[] = [{ id: 'cream', name: 'Cream', c: '#eadfc8' }, { id: 'sage', name: 'Sage', c: '#bccdb0' }, { id: 'sky', name: 'Sky', c: '#bcd2e4' }, { id: 'rose', name: 'Blush', c: '#e6c4bc' }, { id: 'sand', name: 'Sand', c: '#d9c19a' }, { id: 'char', name: 'Charcoal', c: '#6a6f7c' }];
