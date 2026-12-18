/**
 * Everything that can go in a home. Floor items occupy a shape of 1 m cells (`cells`, in the item's own frame: u along its width from the left, v from its back toward its front), so a
 * 2-seater is two cells, a double bed four and an L-shaped sofa four in an L. Any floor item can be rotated and mirrored. Only things that need plumbing (kitchen units, the fridge)
 * must stand against a wall (`wall`); everything else can float in the middle of a room. Wall items (pictures, shelves) hang on the wall slots. Rugs sit under furniture and are walkable.
 * `model` names the builder in src/art/furniture.ts and `o` its options (style, size), so one builder serves many styles and qualities.
 */
export type Tint = 'fabric' | 'leather' | 'wood' | 'paint' | 'metal' | 'frame' | 'stone';
export interface Colourway { id: string; name: string; c1: string; c2: string }
const cw = (id: string, name: string, c1: string, c2: string): Colourway => ({ id, name, c1, c2 });
export const COLOURS: Record<Tint, Colourway[]> = {
  fabric: [cw('teal', 'Teal', '#3f7f86', '#2c5d63'), cw('mustard', 'Mustard', '#d79b2b', '#b8553a'), cw('rust', 'Rust', '#b8553a', '#8c3b27'), cw('slate', 'Slate', '#6b7585', '#4a5363'), cw('cream', 'Cream', '#e8dcc2', '#c9b896'), cw('forest', 'Forest', '#3f7a52', '#2c5a3a'), cw('plum', 'Plum', '#7a4a8a', '#563466'), cw('navy', 'Navy', '#34507e', '#243958')],
  leather: [cw('cognac', 'Cognac', '#9a5a2e', '#6e3f1f'), cw('black', 'Black', '#2d2c33', '#1a1a1f'), cw('tan', 'Tan', '#c49a68', '#9a7447'), cw('oxblood', 'Oxblood', '#6e2230', '#4a1520'), cw('ivory', 'Ivory', '#e9e1d0', '#c8bda4'), cw('forest', 'Forest', '#2f5a42', '#1f3d2d'), cw('navy', 'Navy', '#2b3d5e', '#1b2840')],
  wood: [cw('oak', 'Oak', '#c9a06a', '#a8743f'), cw('walnut', 'Walnut', '#8a5a36', '#6e4a2a'), cw('birch', 'Birch', '#e3cfa6', '#c9b07c'), cw('ebony', 'Ebony', '#4a3a34', '#2f2420'), cw('cherry', 'Cherry', '#a8503a', '#823a2a'), cw('white', 'Whitewash', '#ece6da', '#cfc7b6')],
  paint: [cw('cream', 'Cream', '#efe3c8', '#d9c9a4'), cw('white', 'White', '#f4f1ea', '#d6d2c8'), cw('sage', 'Sage', '#a9c0a0', '#84a07a'), cw('sky', 'Powder blue', '#a9c6df', '#7fa3c4'), cw('char', 'Charcoal', '#4a4f5c', '#333844'), cw('brick', 'Brick', '#b8553a', '#8c3b27'), cw('mint', 'Mint', '#9fd9c4', '#6fb8a0')],
  metal: [cw('steel', 'Steel', '#aab4c4', '#7c879a'), cw('black', 'Black', '#3a3d48', '#23252e'), cw('brass', 'Brass', '#d8b04a', '#a88428'), cw('white', 'White', '#f1f1ee', '#cfcfca'), cw('red', 'Red', '#c8402f', '#962e22')],
  frame: [cw('black', 'Black', '#2a2d38', '#12151b'), cw('oak', 'Oak', '#b88a52', '#8a5f32'), cw('white', 'White', '#f1ede4', '#cfc9bb'), cw('gold', 'Gold', '#e2b13c', '#a97f1c')],
  stone: [cw('white', 'Carrara', '#eeeae4', '#c9c4bb'), cw('black', 'Nero', '#2c2c33', '#17171c'), cw('grey', 'Slate', '#8b909c', '#666b78'), cw('green', 'Verde', '#4e7a64', '#35574a'), cw('sand', 'Travertine', '#d8c8a8', '#b8a684')],
};
export type Group = 'seating' | 'tables' | 'storage' | 'kitchen' | 'bedroom' | 'bathroom' | 'decor' | 'rugs' | 'wall';
export type Layer = 'floor' | 'rug' | 'wall';
export type Opts = Record<string, number | string | boolean>;
export interface ItemDef {
  id: string; name: string; group: Group; kind: string; layer: Layer; tint: Tint; model: string; o: Opts;
  /** floor and rug items: the cells it covers [u, v] */
  cells: [number, number][];
  /** 1 basic, 2 standard, 3 premium, 4 luxury */
  q: 1 | 2 | 3 | 4;
  /** floor items that must stand against a wall (kitchen units, fridges) */
  wall?: boolean;
  /** reaches the wall layer above it: nothing can hang behind it */
  tall?: boolean;
  /** wall items: width in wall slots */
  w?: number;
  /** price for the later money system; not charged yet */
  price: number;
}
export const QUALITY = ['', 'Basic', 'Standard', 'Premium', 'Luxury'];
const row = (n: number): [number, number][] => Array.from({ length: n }, (_, u) => [u, 0] as [number, number]);
const rect = (w: number, d: number): [number, number][] => { const o: [number, number][] = []; for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) o.push([u, v]); return o; };
const ell = (n: number): [number, number][] => [...row(n), [n - 1, 1]];   // a row with one cell in front of its right end
type X = { wall?: boolean; tall?: boolean; o?: Opts };
const f = (id: string, name: string, group: Group, kind: string, tint: Tint, model: string, cells: [number, number][], q: 1 | 2 | 3 | 4, price: number, x: X = {}): ItemDef =>
  ({ id, name, group, kind, layer: 'floor', tint, model, o: x.o ?? {}, cells, q, price, ...(x.wall ? { wall: true } : {}), ...(x.tall ? { tall: true } : {}) });
const wl = (id: string, name: string, kind: string, tint: Tint, model: string, w: number, q: 1 | 2 | 3 | 4, price: number, o: Opts = {}): ItemDef => ({ id, name, group: 'wall', kind, layer: 'wall', tint, model, o, cells: [], q, price, w });
const rg = (id: string, name: string, model: string, cells: [number, number][], q: 1 | 2 | 3 | 4, price: number, o: Opts = {}): ItemDef => ({ id, name, group: 'rugs', kind: 'Rugs', layer: 'rug', tint: 'fabric', model, o, cells, q, price });

export const ITEMS: ItemDef[] = [
  // ---- seating
  f('sofa2b', 'Basic 2-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(2), 1, 280, { o: { style: 'basic', w: 2 } }), f('sofa3b', 'Basic 3-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(3), 1, 380, { o: { style: 'basic', w: 3 } }),
  f('sofaCb', 'Basic corner sofa', 'seating', 'Sofas', 'fabric', 'sofa', ell(3), 1, 520, { o: { style: 'basic', w: 3, chaise: 1 } }),
  f('sofa2', 'Classic 2-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(2), 2, 600, { o: { style: 'classic', w: 2 } }), f('sofa3', 'Classic 3-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(3), 2, 850, { o: { style: 'classic', w: 3 } }),
  f('sofaC', 'Classic corner sofa', 'seating', 'Sofas', 'fabric', 'sofa', ell(3), 2, 1200, { o: { style: 'classic', w: 3, chaise: 1 } }),
  f('sofa2d', 'Designer 2-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(2), 3, 1500, { o: { style: 'designer', w: 2 } }), f('sofa3d', 'Designer 3-seater', 'seating', 'Sofas', 'fabric', 'sofa', row(3), 3, 2100, { o: { style: 'designer', w: 3 } }),
  f('sofaCd', 'Designer corner sofa', 'seating', 'Sofas', 'fabric', 'sofa', ell(3), 3, 2900, { o: { style: 'designer', w: 3, chaise: 1 } }),
  f('sofa2c', 'Chesterfield 2-seater', 'seating', 'Sofas', 'leather', 'sofa', row(2), 4, 3200, { o: { style: 'chester', w: 2 } }), f('sofa3c', 'Chesterfield 3-seater', 'seating', 'Sofas', 'leather', 'sofa', row(3), 4, 4400, { o: { style: 'chester', w: 3 } }),
  f('sofaCc', 'Chesterfield corner', 'seating', 'Sofas', 'leather', 'sofa', ell(3), 4, 5900, { o: { style: 'chester', w: 3, chaise: 1 } }),
  f('armb', 'Basic armchair', 'seating', 'Armchairs', 'fabric', 'sofa', row(1), 1, 150, { o: { style: 'basic', w: 1 } }), f('armchair', 'Classic armchair', 'seating', 'Armchairs', 'fabric', 'sofa', row(1), 2, 350, { o: { style: 'classic', w: 1 } }),
  f('armw', 'Wingback armchair', 'seating', 'Armchairs', 'fabric', 'wing', row(1), 3, 900), f('arml', 'Lounge chair', 'seating', 'Armchairs', 'fabric', 'sofa', row(1), 3, 1100, { o: { style: 'designer', w: 1 } }),
  f('armc', 'Club chair', 'seating', 'Armchairs', 'leather', 'sofa', row(1), 4, 1800, { o: { style: 'chester', w: 1 } }), f('egg', 'Egg chair', 'seating', 'Armchairs', 'fabric', 'egg', row(1), 4, 2400),
  f('bean', 'Bean bag', 'seating', 'Casual', 'fabric', 'bean', row(1), 1, 80), f('pouf', 'Pouf', 'seating', 'Casual', 'fabric', 'pouf', row(1), 1, 90), f('stool', 'Stool', 'seating', 'Casual', 'wood', 'stool', row(1), 1, 45),
  f('ottoman', 'Ottoman', 'seating', 'Casual', 'leather', 'ottoman', row(1), 2, 260), f('bench', 'Bench', 'seating', 'Casual', 'wood', 'bench', row(2), 2, 320), f('chaise', 'Chaise longue', 'seating', 'Casual', 'fabric', 'chaise', row(2), 3, 1300),
  // ---- tables and media
  f('coffeeb', 'Basic coffee table', 'tables', 'Coffee tables', 'wood', 'table', row(1), 1, 70, { o: { style: 'legs', w: 1.0, d: 0.6, h: 0.4 } }), f('coffee', 'Classic coffee table', 'tables', 'Coffee tables', 'wood', 'table', row(2), 2, 220, { o: { style: 'legs', w: 1.4, d: 0.7, h: 0.42 } }),
  f('coffeer', 'Round coffee table', 'tables', 'Coffee tables', 'wood', 'table', row(1), 2, 260, { o: { style: 'round', w: 0.9, d: 0.9, h: 0.42 } }), f('coffeeg', 'Glass coffee table', 'tables', 'Coffee tables', 'metal', 'table', row(2), 3, 700, { o: { style: 'glass', w: 1.4, d: 0.7, h: 0.4 } }),
  f('coffeem', 'Marble coffee table', 'tables', 'Coffee tables', 'stone', 'table', row(2), 4, 1900, { o: { style: 'block', w: 1.4, d: 0.8, h: 0.38 } }),
  f('side', 'Side table', 'tables', 'Side tables', 'wood', 'table', row(1), 1, 60, { o: { style: 'round', w: 0.5, d: 0.5, h: 0.5 } }), f('console', 'Console table', 'tables', 'Side tables', 'wood', 'table', row(2), 2, 330, { o: { style: 'console', w: 1.7, d: 0.4, h: 0.8 } }),
  f('tvb', 'Basic TV stand', 'tables', 'TV units', 'wood', 'tv', row(2), 1, 160, { o: { style: 'basic' } }), f('tvunit', 'Classic TV unit', 'tables', 'TV units', 'wood', 'tv', row(2), 2, 480, { o: { style: 'classic' } }),
  f('tvw', 'Floating media wall', 'tables', 'TV units', 'wood', 'tv', row(3), 3, 1600, { o: { style: 'wall' } }), f('tvl', 'Cinema credenza', 'tables', 'TV units', 'stone', 'tv', row(3), 4, 4200, { o: { style: 'lux' } }),
  f('dining2b', 'Basic dining set (2)', 'tables', 'Dining sets', 'wood', 'dining', rect(1, 2), 1, 220, { o: { style: 'basic', seats: 2 } }), f('dining2', 'Classic dining set (2)', 'tables', 'Dining sets', 'wood', 'dining', rect(1, 2), 2, 360, { o: { style: 'classic', seats: 2 } }),
  f('dining4b', 'Basic dining set (4)', 'tables', 'Dining sets', 'wood', 'dining', rect(2, 2), 1, 380, { o: { style: 'basic', seats: 4 } }), f('dining4', 'Classic dining set (4)', 'tables', 'Dining sets', 'wood', 'dining', rect(2, 2), 2, 640, { o: { style: 'classic', seats: 4 } }),
  f('dining4r', 'Round marble dining set', 'tables', 'Dining sets', 'stone', 'dining', rect(2, 2), 3, 2100, { o: { style: 'round', seats: 4 } }), f('dining6', 'Designer dining set (6)', 'tables', 'Dining sets', 'wood', 'dining', rect(3, 2), 4, 3800, { o: { style: 'designer', seats: 6 } }),
  f('deskb', 'Basic desk', 'tables', 'Desks', 'wood', 'desk', row(2), 1, 140, { o: { style: 'basic' } }), f('desk', 'Classic desk', 'tables', 'Desks', 'wood', 'desk', row(2), 2, 300, { o: { style: 'classic' } }),
  f('desks', 'Standing desk', 'tables', 'Desks', 'metal', 'desk', row(2), 3, 750, { o: { style: 'stand' } }), f('deske', 'Executive corner desk', 'tables', 'Desks', 'wood', 'desk', ell(3), 4, 2600, { o: { style: 'exec' } }),
  f('chairb', 'Basic office chair', 'tables', 'Desk chairs', 'fabric', 'chair', row(1), 1, 60, { o: { style: 'basic' } }), f('chair', 'Office chair', 'tables', 'Desk chairs', 'fabric', 'chair', row(1), 2, 140, { o: { style: 'classic' } }),
  f('chairg', 'Gaming chair', 'tables', 'Desk chairs', 'fabric', 'chair', row(1), 3, 380, { o: { style: 'gaming' } }), f('chaire', 'Executive chair', 'tables', 'Desk chairs', 'leather', 'chair', row(1), 4, 900, { o: { style: 'exec' } }),
  // ---- storage
  f('shelfc', 'Cube shelf', 'storage', 'Shelves', 'wood', 'shelf', row(2), 1, 110, { o: { style: 'cube', w: 2 } }), f('shelf1', 'Bookshelf', 'storage', 'Shelves', 'wood', 'shelf', row(1), 2, 190, { tall: true, o: { style: 'books', w: 1 } }),
  f('shelf2', 'Wide bookshelf', 'storage', 'Shelves', 'wood', 'shelf', row(2), 2, 340, { tall: true, o: { style: 'books', w: 2 } }), f('cabinet', 'Display cabinet', 'storage', 'Shelves', 'wood', 'shelf', row(1), 3, 820, { tall: true, o: { style: 'glass', w: 1 } }),
  f('library', 'Library wall', 'storage', 'Shelves', 'wood', 'shelf', row(3), 4, 2400, { tall: true, o: { style: 'books', w: 3, rich: true } }),
  f('wardrobeb', 'Basic wardrobe', 'storage', 'Wardrobes', 'paint', 'wardrobe', row(1), 1, 160, { tall: true, o: { style: 'basic', n: 1 } }), f('wardrobe1', 'Wardrobe', 'storage', 'Wardrobes', 'paint', 'wardrobe', row(1), 2, 320, { tall: true, o: { style: 'classic', n: 1 } }),
  f('wardrobe2', 'Wide wardrobe', 'storage', 'Wardrobes', 'paint', 'wardrobe', row(2), 2, 560, { tall: true, o: { style: 'classic', n: 2 } }), f('wardrobes', 'Mirrored sliding wardrobe', 'storage', 'Wardrobes', 'paint', 'wardrobe', row(3), 3, 1400, { tall: true, o: { style: 'mirror', n: 3 } }),
  f('dresserb', 'Small drawers', 'storage', 'Drawers', 'wood', 'dresser', row(1), 1, 90, { o: { style: 'small', n: 1 } }), f('dresser', 'Dresser', 'storage', 'Drawers', 'wood', 'dresser', row(2), 2, 380, { o: { style: 'classic', n: 2 } }),
  f('sideboard', 'Sideboard', 'storage', 'Drawers', 'wood', 'dresser', row(3), 3, 1100, { o: { style: 'sideboard', n: 3 } }), f('chest', 'Tall chest of drawers', 'storage', 'Drawers', 'wood', 'dresser', row(1), 2, 280, { tall: true, o: { style: 'tall', n: 1 } }),
  // ---- kitchen (units and the fridge stand against a wall: they need the plumbing and power)
  f('counter2b', 'Basic kitchen (2)', 'kitchen', 'Kitchen units', 'paint', 'counter', row(2), 1, 280, { wall: true, o: { style: 'basic', n: 2 } }), f('counter3b', 'Basic kitchen (3)', 'kitchen', 'Kitchen units', 'paint', 'counter', row(3), 1, 400, { wall: true, o: { style: 'basic', n: 3 } }),
  f('counter2', 'Classic kitchen (2)', 'kitchen', 'Kitchen units', 'paint', 'counter', row(2), 2, 420, { wall: true, o: { style: 'classic', n: 2 } }), f('counter3', 'Classic kitchen (3)', 'kitchen', 'Kitchen units', 'paint', 'counter', row(3), 2, 600, { wall: true, o: { style: 'classic', n: 3 } }),
  f('counterC', 'Classic corner kitchen', 'kitchen', 'Kitchen units', 'paint', 'counter', ell(3), 2, 880, { wall: true, o: { style: 'classic', n: 3, corner: 1 } }), f('counter3p', 'Marble kitchen (3)', 'kitchen', 'Kitchen units', 'paint', 'counter', row(3), 4, 2600, { wall: true, o: { style: 'premium', n: 3 } }),
  f('counterCp', 'Marble corner kitchen', 'kitchen', 'Kitchen units', 'paint', 'counter', ell(3), 4, 3400, { wall: true, o: { style: 'premium', n: 3, corner: 1 } }),
  f('island', 'Kitchen island', 'kitchen', 'Islands', 'paint', 'island', row(2), 3, 1400), f('islandL', 'Large island with stools', 'kitchen', 'Islands', 'paint', 'island', rect(3, 2), 4, 3000, { o: { big: true } }),
  f('fridges', 'Compact fridge', 'kitchen', 'Fridges', 'metal', 'fridge', row(1), 1, 260, { wall: true, o: { style: 'small' } }), f('fridge', 'Fridge-freezer', 'kitchen', 'Fridges', 'metal', 'fridge', row(1), 2, 520, { wall: true, tall: true, o: { style: 'classic' } }),
  f('fridged', 'Double-door fridge', 'kitchen', 'Fridges', 'metal', 'fridge', row(2), 3, 1500, { wall: true, tall: true, o: { style: 'double' } }),
  // ---- bedroom
  f('bed1b', 'Basic single bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(1, 2), 1, 220, { o: { style: 'basic', w: 1 } }), f('bed1', 'Single bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(1, 2), 2, 420, { o: { style: 'classic', w: 1 } }),
  f('bed2b', 'Basic double bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(2, 2), 1, 380, { o: { style: 'basic', w: 2 } }), f('bed2', 'Double bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(2, 2), 2, 780, { o: { style: 'classic', w: 2 } }),
  f('bed2u', 'Upholstered double bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(2, 2), 3, 1700, { o: { style: 'uph', w: 2 } }), f('bed3', 'King bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(3, 2), 3, 2300, { o: { style: 'uph', w: 3 } }),
  f('bed4p', 'Four-poster king bed', 'bedroom', 'Beds', 'fabric', 'bed', rect(3, 2), 4, 5200, { o: { style: 'poster', w: 3 } }),
  f('nightb', 'Basic bedside table', 'bedroom', 'Bedside', 'wood', 'night', row(1), 1, 50, { o: { style: 'basic' } }), f('nightstand', 'Nightstand', 'bedroom', 'Bedside', 'wood', 'night', row(1), 2, 120, { o: { style: 'classic' } }), f('nightd', 'Designer bedside', 'bedroom', 'Bedside', 'wood', 'night', row(1), 3, 380, { o: { style: 'designer' } }),
  // ---- bathroom
  f('toilet', 'Toilet', 'bathroom', 'Fittings', 'paint', 'toilet', row(1), 1, 180), f('sink', 'Sink and cabinet', 'bathroom', 'Fittings', 'paint', 'vanity', row(1), 1, 220, { o: { n: 1 } }), f('vanity2', 'Double vanity', 'bathroom', 'Fittings', 'stone', 'vanity', row(2), 3, 1200, { o: { n: 2 } }),
  f('shower', 'Shower cubicle', 'bathroom', 'Showers and baths', 'metal', 'shower', row(1), 2, 600, { o: { w: 1 } }), f('shower2', 'Walk-in shower', 'bathroom', 'Showers and baths', 'stone', 'shower', row(2), 3, 1800, { o: { w: 2 } }),
  f('bath', 'Bathtub', 'bathroom', 'Showers and baths', 'paint', 'bath', row(2), 2, 700, { o: { style: 'classic' } }), f('bathf', 'Freestanding bath', 'bathroom', 'Showers and baths', 'paint', 'bath', row(2), 4, 3600, { o: { style: 'free' } }), f('washer', 'Washing machine', 'bathroom', 'Fittings', 'metal', 'washer', row(1), 1, 380),
  // ---- decor
  f('cactus', 'Cactus', 'decor', 'Plants', 'paint', 'plant', row(1), 1, 25, { o: { style: 'cactus' } }), f('plant', 'Potted plant', 'decor', 'Plants', 'paint', 'plant', row(1), 1, 60, { o: { style: 'bush' } }),
  f('fig', 'Fiddle-leaf fig', 'decor', 'Plants', 'paint', 'plant', row(1), 2, 160, { o: { style: 'fig' } }), f('palm', 'Large palm', 'decor', 'Plants', 'paint', 'plant', row(1), 3, 380, { o: { style: 'palm' } }),
  f('flampb', 'Basic floor lamp', 'decor', 'Lighting', 'metal', 'lamp', row(1), 1, 45, { o: { style: 'basic' } }), f('flamp', 'Tripod floor lamp', 'decor', 'Lighting', 'wood', 'lamp', row(1), 2, 160, { o: { style: 'tripod' } }), f('flampa', 'Arc floor lamp', 'decor', 'Lighting', 'metal', 'lamp', row(1), 3, 520, { o: { style: 'arc' } }),
  f('easel', 'Painting on an easel', 'decor', 'Art', 'wood', 'easel', row(1), 2, 240), f('cheval', 'Standing mirror', 'decor', 'Art', 'frame', 'cheval', row(1), 3, 420), f('statue', 'Marble statue', 'decor', 'Art', 'stone', 'statue', row(1), 4, 2800),
  f('vase', 'Vase on a stand', 'decor', 'Art', 'paint', 'vase', row(1), 2, 130), f('screen', 'Folding screen', 'decor', 'Art', 'wood', 'screen', row(2), 2, 290),
  f('tank', 'Aquarium', 'decor', 'Features', 'metal', 'tank', row(2), 4, 2200, { tall: true }), f('fire', 'Fireplace', 'decor', 'Features', 'stone', 'fire', row(2), 3, 1900, { tall: true }),
  f('piano', 'Grand piano', 'decor', 'Features', 'frame', 'piano', rect(2, 2), 4, 9800), f('pool', 'Pool table', 'decor', 'Features', 'wood', 'pool', rect(3, 2), 4, 6200), f('barcart', 'Bar cart', 'decor', 'Features', 'metal', 'barcart', row(1), 3, 480), f('bike', 'Exercise bike', 'decor', 'Features', 'paint', 'bike', row(1), 2, 420),
  // ---- rugs (under everything, walkable)
  rg('runner', 'Runner (3 x 1)', 'rug', row(3), 1, 110, { style: 'rect', w: 3, d: 1 }), rg('rugS', 'Rug (2 x 2)', 'rug', rect(2, 2), 1, 150, { style: 'rect', w: 2, d: 2 }), rg('rugL', 'Rug (3 x 2)', 'rug', rect(3, 2), 2, 240, { style: 'rect', w: 3, d: 2 }),
  rg('rugR', 'Round rug', 'rug', rect(2, 2), 2, 260, { style: 'round', w: 2, d: 2 }), rg('rugH', 'Shag rug (3 x 2)', 'rug', rect(3, 2), 3, 520, { style: 'shag', w: 3, d: 2 }), rg('rugP', 'Large patterned rug (4 x 3)', 'rug', rect(4, 3), 4, 1400, { style: 'pattern', w: 4, d: 3 }),
  // ---- on the wall
  wl('art1', 'Small picture', 'Pictures', 'frame', 'art', 1, 1, 70), wl('art2', 'Wide picture', 'Pictures', 'frame', 'art', 2, 2, 130), wl('art3', 'Large picture', 'Pictures', 'frame', 'art', 3, 3, 210), wl('gallery', 'Gallery set', 'Pictures', 'frame', 'gallery', 3, 3, 340),
  wl('mirror', 'Mirror', 'Fixtures', 'frame', 'mirror', 1, 2, 95), wl('clock', 'Wall clock', 'Fixtures', 'metal', 'clock', 1, 1, 55), wl('wshelf', 'Wall shelf', 'Fixtures', 'wood', 'wshelf', 2, 2, 120), wl('sconce', 'Wall light', 'Fixtures', 'metal', 'sconce', 1, 3, 180), wl('neon', 'Neon sign', 'Fixtures', 'metal', 'neon', 2, 4, 420),
];
export const GROUPS: { id: Group; name: string }[] = [{ id: 'seating', name: 'Seating' }, { id: 'tables', name: 'Tables' }, { id: 'storage', name: 'Storage' }, { id: 'kitchen', name: 'Kitchen' }, { id: 'bedroom', name: 'Bedroom' }, { id: 'bathroom', name: 'Bathroom' }, { id: 'decor', name: 'Decor' }, { id: 'rugs', name: 'Rugs' }, { id: 'wall', name: 'Walls' }];
export const def = (id: string) => ITEMS.find((d) => d.id === id);
/** width and depth of an item's footprint in cells (wall items: their width, depth 0) */
export const bounds = (d: ItemDef) => ({ w: d.layer === 'wall' ? d.w ?? 1 : Math.max(...d.cells.map((c) => c[0])) + 1, d: d.layer === 'wall' ? 0 : Math.max(...d.cells.map((c) => c[1])) + 1 });

export interface FloorStyle { id: string; name: string; c1: string; c2: string }
export const FLOORS: FloorStyle[] = [{ id: 'oak', name: 'Oak boards', c1: '#c29862', c2: '#3c2410' }, { id: 'walnut', name: 'Walnut boards', c1: '#8a5a36', c2: '#241208' }, { id: 'ash', name: 'Pale ash', c1: '#e0cfae', c2: '#5a4630' }, { id: 'grey', name: 'Grey concrete', c1: '#8b909c', c2: '#2a2d38' }, { id: 'slate', name: 'Slate tile', c1: '#4c5566', c2: '#141820' },
  { id: 'herring', name: 'Herringbone', c1: '#b48552', c2: '#3c2410' }, { id: 'marble', name: 'White marble', c1: '#ece8e2', c2: '#8a8f9c' }, { id: 'checker', name: 'Black and white tile', c1: '#f1eee8', c2: '#23252e' }];
export const WALLS: { id: string; name: string; c: string; kind?: 'brick' | 'stripe' | 'panel' }[] = [{ id: 'cream', name: 'Cream', c: '#eadfc8' }, { id: 'sage', name: 'Sage', c: '#bccdb0' }, { id: 'sky', name: 'Sky', c: '#bcd2e4' }, { id: 'rose', name: 'Blush', c: '#e6c4bc' }, { id: 'sand', name: 'Sand', c: '#d9c19a' }, { id: 'char', name: 'Charcoal', c: '#6a6f7c' },
  { id: 'brick', name: 'Red brick', c: '#a8563c', kind: 'brick' }, { id: 'stripe', name: 'Striped paper', c: '#d9d0bb', kind: 'stripe' }, { id: 'panel', name: 'Navy panelling', c: '#34507e', kind: 'panel' }, { id: 'ivory', name: 'Ivory', c: '#f3efe6' }];
