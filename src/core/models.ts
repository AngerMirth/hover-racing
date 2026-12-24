/**
 * Every part MODEL: what it is called, who makes it, what it does, what it costs and when it can be bought. Data only; stats.ts applies it and parts.ts sells it.
 *
 * The rule for the whole range (pinned by test/parts.test.ts): no part may be at least as good as another in every respect while also being no harder to get.
 * Each one is the right answer to something and pays for it somewhere else. All numbers are tunable placeholders.
 *
 * `lvl` is the league that opens a part: 0 Feeder, 1 League 4, 2 League 3, 3 League 2, 4 League 1. `sponsor` parts are sold only to teams that maker sponsors.
 */
export type MakerId = 'okabe' | 'brannoch' | 'halberd' | 'aurelle' | 'voltaic' | 'strake' | 'vesper' | 'ferrow';
export const MAKERS: Record<MakerId, { name: string; creed: string; accent: string }> = {
  okabe: { name: 'Okabe Works', creed: 'The sensible middle: honest parts that behave and keep running.', accent: '#e9eef3' },
  brannoch: { name: 'Brannoch Salvage', creed: 'Cheap to get on the grid. You pay later, in the garage.', accent: '#b5713f' },
  halberd: { name: 'Halberd Heavy', creed: 'Built to be hit. Weight is the price of finishing.', accent: '#ffb21e' },
  aurelle: { name: 'Aurelle', creed: 'Light, exquisite, expensive, and not to be bumped.', accent: '#d9c27a' },
  voltaic: { name: 'Voltaic', creed: 'Everything turned up. Hungry, sharp and temperamental.', accent: '#b06bff' },
  strake: { name: 'Strake Aero', creed: 'Glued to the road. You feel the drag on the straights.', accent: '#19d3c5' },
  vesper: { name: 'Vesper', creed: 'Slippery and long-legged. Lives for the long straight.', accent: '#e5484d' },
  ferrow: { name: 'Ferrow', creed: 'Turns first, thinks later. For drivers who like it lively.', accent: '#8fdc3c' },
};

export interface ModelBase { name: string; maker: MakerId; note: string; lvl: number; sponsor?: boolean; /** dollars for the standard grade */ price: number }

export type ChassisId = 'needle' | 'warden' | 'maul' | 'kite' | 'mako' | 'ampere' | 'anvil' | 'manta' | 'lancet' | 'wisp' | 'sovereign';
export interface ChassisModel extends ModelBase { mass: number; drag: number; stability: number; cg: number; tough: number; turn: number; grip: number }
const ch = (maker: MakerId, name: string, lvl: number, price: number, mass: number, drag: number, stability: number, cg: number, tough: number, turn: number, grip: number, note: string, sponsor = false): ChassisModel =>
  ({ maker, name, lvl, price, mass, drag, stability, cg, tough, turn, grip, note, sponsor });
export const CHASSIS_MODELS: Record<ChassisId, ChassisModel> = {
  needle: ch('vesper', 'Needle', 0, 1.4e6, 0.92, 0.93, -0.15, 0.1, 0.95, 1, 0, 'Long and low. Light and slippery, a touch nervous.'),
  warden: ch('okabe', 'Warden', 0, 1.3e6, 1, 1, 0, 0.2, 1, 1, 0, 'High cockpit, no surprises.'),
  maul: ch('halberd', 'Maul', 0, 1.2e6, 1.12, 1.07, 0.35, 0.32, 1.3, 1, 0, 'Blunt and heavy. Takes a knock and holds its line.'),
  kite: ch('brannoch', 'Kite', 0, 0.55e6, 1.06, 1.05, -0.05, 0.2, 0.88, 1.02, 0, 'A bare frame with skins on. By far the cheapest way to own a car.'),
  mako: ch('ferrow', 'Mako', 1, 1.6e6, 0.95, 1, -0.35, 0.05, 0.9, 1.07, 0, 'Short and darty. Rotates eagerly; will rotate too far.'),
  ampere: ch('voltaic', 'Ampere', 1, 1.7e6, 0.97, 0.97, -0.1, 0.15, 0.82, 1, 0.35, 'Open-spined and grippy. The structure is the weak point.'),
  anvil: ch('halberd', 'Anvil', 2, 1.9e6, 1.19, 1.08, 0.55, 0.3, 1.7, 0.96, 0, 'A rolling wall. Very hard to break, very hard to hurry.'),
  manta: ch('strake', 'Manta', 2, 2.4e6, 1.08, 1.07, 0.25, 0.18, 1.05, 0.98, 1.4, 'Wide and flat. The floor does the work in corners.'),
  lancet: ch('vesper', 'Lancet', 2, 2.5e6, 0.95, 0.85, 0.1, 0.25, 0.88, 0.94, -0.4, 'Made for straight lines. Reluctant everywhere else.'),
  wisp: ch('aurelle', 'Wisp', 3, 3.4e6, 0.82, 0.93, -0.2, 0.12, 0.68, 1.02, 0, 'Almost nothing there. Very quick, very breakable.'),
  sovereign: ch('aurelle', 'Sovereign', 2, 2.8e6, 0.88, 0.9, 0.1, 0.15, 1, 1.02, 0.5, 'The works tub Aurelle lends only to its own teams.', true),
};

export type EngineId = 'cyclone' | 'lance' | 'mule' | 'salvage' | 'bulldog' | 'monsoon' | 'snap' | 'gale' | 'arc' | 'stiletto' | 'seraph' | 'tempest' | 'zephyr';
export interface EngineModel extends ModelBase {
  thrust: number; top: number; mass: number; /** how quickly power arrives under the throttle */ spool: number; teu: 2 | 4 | 6; /** how likely it is to fade or fail when maintenance is skimped */ risk: number; /** a standard service kit, per race */ service: number; drag: number;
}
const en = (maker: MakerId, name: string, lvl: number, price: number, thrust: number, top: number, mass: number, spool: number, teu: 2 | 4 | 6, risk: number, service: number, note: string, drag = 1, sponsor = false): EngineModel =>
  ({ maker, name, lvl, price, thrust, top, mass, spool, teu, risk, service, note, drag, sponsor });
export const ENGINE_MODELS: Record<EngineId, EngineModel> = {
  cyclone: en('okabe', 'Cyclone', 0, 5.4e6, 13.5, 70, 0.03, 1, 4, 1, 55e3, 'Wide intake. Strong off the corners.'),
  lance: en('vesper', 'Lance', 0, 4.6e6, 11, 79, 0.01, 1, 2, 1, 55e3, 'Long and slim. Slower to get going, faster at the end.'),
  mule: en('brannoch', 'Mule', 0, 1.6e6, 11.6, 70, 0.05, 0.85, 4, 1.5, 75e3, 'Heavy, dull and very cheap to buy.'),
  salvage: en('brannoch', 'Scrapper', 0, 2.4e6, 13.6, 72, 0.042, 1, 4, 2.4, 82e3, 'Rebuilt from wrecks. Surprisingly quick, while it lasts.'),
  bulldog: en('halberd', 'Bulldog', 1, 5.0e6, 15.2, 68, 0.062, 0.9, 4, 0.45, 45e3, 'Enormous shove, low ceiling, hardly ever complains.'),
  monsoon: en('okabe', 'Monsoon', 1, 4.0e6, 11.8, 73, 0.022, 1.05, 2, 0.6, 38e3, 'The thrifty one: cheap servicing, dependable.'),
  snap: en('ferrow', 'Snap', 1, 5.8e6, 13.2, 69, 0.015, 1.55, 4, 1.2, 60e3, 'Power the instant you ask for it.'),
  gale: en('strake', 'Gale', 2, 5.6e6, 12, 75, 0.02, 1, 2, 0.9, 55e3, 'Ducted and clean: drags less than anything its size.', 0.975),
  arc: en('voltaic', 'Arc', 2, 6.8e6, 14.8, 74, 0.032, 1.35, 6, 1.6, 80e3, 'Huge punch and a short temper.'),
  stiletto: en('vesper', 'Stiletto', 2, 6.4e6, 10.4, 84, 0.015, 0.7, 4, 1.2, 65e3, 'The highest top speed made. Takes an age to get there.'),
  seraph: en('aurelle', 'Seraph', 3, 9.5e6, 13.6, 77, 0.002, 1.15, 4, 1.3, 72e3, 'Feather-light and fast everywhere, at a price.'),
  zephyr: en('vesper', 'Zephyr', 2, 7.6e6, 12.8, 82, 0.012, 0.95, 4, 1.8, 76e3, 'The works sprinter: Stiletto speed without the long wait. Highly strung.', 1, true),
  tempest: en('voltaic', 'Tempest', 2, 8.0e6, 15.1, 79, 0.024, 1.3, 6, 1.25, 70e3, 'The works unit. Voltaic builds it only for its partners.', 1, true),
};

export type ControlId = 'blade' | 'delta' | 'plank' | 'sail' | 'box' | 'fork' | 'ring' | 'scythe' | 'petal' | 'claw';
export interface ControlModel extends ModelBase { turn: number; stability: number; drag: number; /** how quickly steering follows the hands */ steer: number; tough: number; mass: number }
const co = (maker: MakerId, name: string, lvl: number, price: number, turn: number, stability: number, drag: number, steer: number, tough: number, mass: number, note: string, sponsor = false): ControlModel =>
  ({ maker, name, lvl, price, turn, stability, drag, steer, tough, mass, note, sponsor });
export const CONTROL_MODELS: Record<ControlId, ControlModel> = {
  blade: co('vesper', 'Blade fins', 0, 0.55e6, 1, 1.7, 1, 1, 1, 0, 'Tall fins. A fair all-round pair.'),
  delta: co('okabe', 'Delta vanes', 0, 0.6e6, 0.93, 2.2, 0.96, 1, 1.05, 0, 'Steady and clean, a little lazy to turn.'),
  plank: co('brannoch', 'Plank and strut', 0, 0.5e6, 1.08, 1.35, 1.05, 1, 1, 0, 'Two boards and some wire. Turns well, drags.'),
  sail: co('brannoch', 'Sailcloth vanes', 0, 0.2e6, 0.98, 1.5, 1.09, 0.85, 0.8, 0, 'Stretched fabric. Nothing is cheaper.'),
  box: co('halberd', 'Box frames', 1, 0.75e6, 0.98, 2.5, 1.04, 0.85, 1.55, 0.03, 'Caged surfaces that survive being leaned on.'),
  fork: co('ferrow', 'Fork blades', 1, 0.9e6, 1.17, 0.85, 1.03, 1.25, 0.85, 0, 'Turns like nothing else. No forgiveness at all.'),
  ring: co('voltaic', 'Ring vanes', 2, 1.0e6, 1.05, 1.6, 1.04, 1.42, 0.9, 0.01, 'The quickest answer to the stick.'),
  scythe: co('vesper', 'Scythes', 2, 1.1e6, 0.9, 1.8, 0.88, 0.9, 0.9, 0, 'Barely there. Free speed if you can live without the turn.'),
  petal: co('aurelle', 'Petal pair', 3, 2.0e6, 1.08, 2, 0.95, 1.15, 0.7, -0.008, 'Good at everything until something touches them.'),
  claw: co('ferrow', 'Claw blades', 2, 1.2e6, 1.16, 1.5, 0.99, 1.3, 0.95, 0, 'The works pair: Fork bite without the fright.', true),
};

export type EmitterId = 'emitter' | 'reclaimed' | 'tractor' | 'piston' | 'skate' | 'slip' | 'coil' | 'talon' | 'halo' | 'tidemark' | 'rampart';
export interface EmitterModel extends ModelBase {
  lift: number; /** cushion stiffness */ spring: number; /** extra travel, m (negative = less) */ travel: number; /** how firmly they resist sideways drift */ hold: number; drag: number; mass: number; tough: number; /** races before replacement */ life: number;
}
const em = (maker: MakerId, name: string, lvl: number, price: number, life: number, lift: number, spring: number, travel: number, hold: number, drag: number, mass: number, tough: number, note: string, sponsor = false): EmitterModel =>
  ({ maker, name, lvl, price, life, lift, spring, travel, hold, drag, mass, tough, note, sponsor });
export const EMITTER_MODELS: Record<EmitterId, EmitterModel> = {
  emitter: em('okabe', 'Standard emitter', 0, 95e3, 3, 1, 1, 0, 1, 1, 0, 1, 'The standard unit, replaced every 3 races.'),
  reclaimed: em('brannoch', 'Reclaimed emitter', 0, 30e3, 2, 0.93, 0.9, 0, 0.95, 1.01, 0.002, 0.88, 'Refurbished throwaways. Weak, but very cheap.'),
  tractor: em('brannoch', 'Tractor emitter', 0, 70e3, 5, 0.95, 0.75, 0.06, 0.85, 1, 0.004, 1.2, 'Farm-machine soft. Floaty, forgiving, lasts.'),
  piston: em('halberd', 'Piston emitter', 1, 130e3, 3, 1, 0.8, 0.1, 0.9, 1.01, 0.006, 1.4, 'Long travel: soaks up jumps and hits, wallows a bit.'),
  skate: em('strake', 'Skate emitter', 1, 140e3, 3, 1.02, 1.35, -0.07, 1.2, 1, 0, 1, 'Stiff. A firm platform that hates a hard landing.'),
  slip: em('vesper', 'Slipstream emitter', 1, 125e3, 3, 0.94, 1, -0.02, 0.97, 0.975, 0, 0.9, 'Faired flat for less drag, at some cost in lift.'),
  coil: em('voltaic', 'Coil emitter', 2, 190e3, 2, 1.1, 1.15, 0, 1.08, 1, 0.001, 0.85, 'Big lift, burns out quickly.'),
  talon: em('ferrow', 'Talon emitter', 2, 170e3, 2, 1, 1.5, -0.09, 1.34, 1, 0, 0.85, 'Rock hard. Changes direction on a coin.'),
  halo: em('aurelle', 'Halo emitter', 3, 260e3, 3, 1.12, 1.05, 0.02, 1.1, 0.99, -0.003, 0.7, 'Light and powerful. Fragile.'),
  rampart: em('halberd', 'Rampart emitter', 1, 155e3, 6, 1.02, 1.1, 0.03, 1.05, 1.015, 0.005, 1.9, 'Halberd partner stock: armoured, shrugs off hits and lasts for ages.', true),
  tidemark: em('okabe', 'Tidemark emitter', 1, 150e3, 5, 1.07, 1.05, 0.04, 1.1, 1, 0, 1.1, 'Okabe partner stock: better everywhere and long-lived.', true),
};

/** An aero piece comes in these styles. The figures scale what that piece normally does. */
export type AeroStyle = 'std' | 'bodge' | 'guard' | 'sliver' | 'stack' | 'cathedral'
  | 'concord' | 'keepsake' | 'bulwark' | 'filigree' | 'arc' | 'apex' | 'slipstream' | 'talon';
export interface AeroStyleModel { name: string; maker: MakerId; note: string; lvl: number; sponsor?: boolean; price: number; grip: number; turn: number; stability: number; drag: number; mass: number; tough: number; only?: string; /** sold only to the maker's Partner */ partner?: boolean }
const ae = (maker: MakerId, name: string, lvl: number, price: number, grip: number, turn: number, stability: number, drag: number, mass: number, tough: number, note: string, only?: string, sponsor = false): AeroStyleModel =>
  ({ maker, name, lvl, price, grip, turn, stability, drag, mass, tough, note, only, sponsor });
/** a piece built for a maker's Partner and nobody else */
const pa = (maker: MakerId, name: string, only: string, lvl: number, price: number, grip: number, turn: number, stability: number, drag: number, mass: number, tough: number, note: string): AeroStyleModel =>
  ({ ...ae(maker, name, lvl, price, grip, turn, stability, drag, mass, tough, note, only, true), partner: true });
/** `price` here multiplies the piece's own price */
export const AERO_STYLES: Record<AeroStyle, AeroStyleModel> = {
  std: ae('okabe', '', 0, 1, 1, 1, 1, 1, 0, 1, 'The standard piece.'),
  bodge: ae('brannoch', 'Patched', 0, 0.35, 0.7, 0.85, 0.85, 1.15, 0, 0.75, 'Tape and offcuts. Most of the job for a third of the money.'),
  guard: ae('halberd', 'Armoured', 1, 1.2, 0.9, 0.9, 1, 1.05, 0.012, 2.1, 'Thick and braced. Stays on the car.'),
  sliver: ae('vesper', 'Low-drag', 1, 1.4, 0.6, 0.8, 0.8, 0.45, 0, 0.9, 'Trimmed right back for speed.'),
  stack: ae('strake', 'Stacked', 2, 1.8, 1.5, 1.2, 1.3, 1.7, 0.006, 0.75, 'Extra elements, extra grip, extra drag. Snaps easily.'),
  cathedral: ae('strake', 'Cathedral', 2, 1.6, 1.75, 1.2, 1.5, 1.45, 0.008, 0.85, 'The towering works wing, for Strake partners only.', 'rearWing', true),
  concord: pa('okabe', 'Concord', 'diffuser', 1, 1.8, 1.35, 1.1, 1.35, 1, 0.002, 1.3, 'Okabe\u2019s own floor: calm, strong and it lasts.'),
  keepsake: pa('brannoch', 'Keepsake', 'fenders', 0, 0.6, 1.15, 1.05, 1.1, 0.92, 0.004, 1.7, 'Hand-beaten by the old man of the yard. Better than it has any right to be.'),
  bulwark: pa('halberd', 'Bulwark', 'frontWing', 1, 1.8, 1.3, 1.05, 1.2, 1.08, 0.01, 2.6, 'A nose plough that happens to make grip.'),
  filigree: pa('aurelle', 'Filigree', 'winglets', 1, 2.4, 1.45, 1.35, 1.35, 0.8, -0.004, 0.7, 'Jewellery that flies. Do not touch anything with it.'),
  arc: pa('voltaic', 'Arc', 'canards', 2, 2, 1.55, 1.7, 1, 1.2, 0.002, 0.8, 'Snaps the nose round like a switch.'),
  apex: pa('strake', 'Apex', 'diffuser', 2, 2.1, 1.8, 1.15, 1.5, 1.35, 0.006, 0.85, 'Glues the tail down. You feel it on the straights.'),
  slipstream: pa('vesper', 'Slipstream', 'rearWing', 2, 1.7, 1.1, 0.95, 1.15, 0.4, 0, 1, 'Holds the car without asking the engines for anything.'),
  talon: pa('ferrow', 'Talon', 'frontWing', 2, 1.9, 1.45, 1.6, 0.85, 1.05, 0, 0.9, 'For a driver who wants the front to bite now.'),
};

export type FrameId = 'light' | 'reinforced';
export interface FrameModel extends ModelBase { massMul: number; tough: number; shield: number }
export const FRAME_MODELS: Record<FrameId, FrameModel> = {
  light: { maker: 'aurelle', name: 'Lightweight construction', lvl: 1, price: 900e3, massMul: 0.93, tough: 0.72, shield: 0, note: 'Thinner everything. Quicker, and breaks more easily.' },
  reinforced: { maker: 'halberd', name: 'Reinforced construction', lvl: 0, price: 600e3, massMul: 1.08, tough: 1.5, shield: 0.1, note: 'Extra bracing. Shrugs off contact, carries the weight.' },
};

export type AssistId = 'hand' | 'anchor' | 'reflex' | 'gyro' | 'livewire' | 'concierge' | 'heirloom';
export interface AssistModel extends ModelBase { response: number; precision: number; stability: number; mass: number }
const as = (maker: MakerId, name: string, lvl: number, price: number, response: number, precision: number, stability: number, mass: number, note: string, sponsor = false): AssistModel =>
  ({ maker, name, lvl, price, response, precision, stability, mass, note, sponsor });
/** what a car has with no kit bought */
export const STOCK_ASSIST = { response: 0.7, precision: 0.8, stability: 0.5 };
export const ASSIST_MODELS: Record<AssistId, AssistModel> = {
  hand: as('brannoch', 'Hand-wound loom', 0, 120e3, 0.9, 0.52, 0.5, 0, 'Snappier steering, but it never gives quite what you asked for.'),
  anchor: as('halberd', 'Anchor stabiliser', 0, 300e3, 0.45, 0.85, 0.8, 0.012, 'Catches slides. Makes the steering heavy.'),
  reflex: as('ferrow', 'Reflex link', 1, 450e3, 1.1, 0.78, 0.25, 0, 'Instant hands, and less help when it lets go.'),
  gyro: as('strake', 'Gyro pack', 2, 800e3, 0.65, 0.82, 0.95, 0.018, 'The most stable car on the grid, a heavy one.'),
  livewire: as('voltaic', 'Livewire', 2, 700e3, 1.3, 0.65, 0.45, 0, 'Faster than your nerves, and a bit jumpy.'),
  concierge: as('aurelle', 'Concierge suite', 3, 2.2e6, 1, 0.96, 0.78, 0.004, 'Everything, smoothly, for a great deal of money.'),
  heirloom: as('brannoch', 'Old hands loom', 0, 250e3, 0.95, 0.88, 0.72, 0, 'A retired mechanic\u2019s own design, for teams Brannoch has adopted.', true),
};
