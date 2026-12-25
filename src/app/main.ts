declare const __BUILD__: string | undefined;
import * as THREE from 'three';
import type { CarBuild, SaveGame } from '../core/types.ts';
import { CHASSIS, CONTROLS, ENGINES, LIVERIES, MOUNTS, PANELS, PRESETS, clone, newSave, nextRide, parseSave } from '../core/build.ts';
import { buildCar, type CarModel } from '../art/car.ts';
import { toon } from '../art/toon.ts';
import { buildGarage, lockText } from './garage.ts';
import { createChatter, type Line } from './chatter.ts';
import { createStage } from '../art/stage.ts';
import { createBay } from '../art/bay.ts';
import { LIGHT, LIGHT_DIR, applyTokens } from '../art/tokens.ts';
import { outlineUniforms, syncOutline } from '../art/toon.ts';
import { type LookTarget, workshopArt } from '../art/workshop.ts';
import { DIO, MON_BEZEL, SCREEN_H, SCREEN_W, createDiorama } from '../art/diorama.ts';
import { standingsScreen } from './standscreen.ts';
import { createHome } from '../art/home.ts';
import { loadAvatars } from '../art/avatar.ts';
import { defaultHome, readHomes, type HomeSave } from '../home/grid.ts';
import { createDecor } from './decor.ts';
import { createCreator } from './creator.ts';
import { HAIR_COLOURS, SKIN_TONES, readLook } from '../art/people.ts';
import { DEFAULT_WEAR } from '../art/wardrobe.ts';
import { createStory, storyField } from './story.ts';
import { createTrial } from './trial.ts';
import { OWNER_LOOK, RIVALS, createSetup, suitNamed, type SetupResult } from './newcareer.ts';
import { BUSH } from '../race/bush.ts';
import { createInput } from './input.ts';
import { fpsPref, renderScale, setFpsPref, startRace } from './race.ts';
import { type Broken, type Damage, brokenParts, describe, mergeBroken, rebuildCost, repairPlan } from '../race/damage.ts';
import { createAfterPanel } from './aftermath.ts';
import { createPodium, type Podium, type PodiumGuest, type PodiumRole } from '../art/podium.ts';
import { rivalMood, setting, type AfterFacts, type Speaker } from '../world/aftermath.ts';
import { ADAPT, paceIndex, updateIndex } from '../core/adaptive.ts';
import { parLap } from '../race/par.ts';
import { KESTREL } from '../race/kestrel.ts';
import { PROVING, createTrack } from '../race/track.ts';
import { STEP, createRace, setRide, step, type RaceState } from '../race/sim.ts';
import { createAi } from '../race/ai.ts';
import { createSponsors } from './sponsorWin.ts';
import { createPortraits } from './portraits.ts';
import { createHandbook } from './handbook.ts';
import { paintPrefs, prefs, setPref } from './prefs.ts';
const CIRCUITS = [KESTREL, PROVING];
type WhereKind = 'hq' | 'garage' | 'staff' | 'inventory' | 'office' | 'lab' | 'setup' | 'trackside' | 'home' | 'person' | 'quali' | 'race';
// each kind of place has its own colour and sign, so it reads at a glance before the words do
const WHERE_COLOUR: Record<WhereKind, string> = { hq: '#e2a336', garage: '#ff8a3d', staff: '#7fd86a', inventory: '#c9a36b', office: '#7aa7ff', lab: '#b98cff', setup: '#ff8a3d', trackside: '#19d3c5', home: '#ff86ad', person: '#ff86ad', quali: '#ffd23d', race: '#ff5a48' };
const WHERE_ICON: Record<WhereKind, string> = {
  hq: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/>',
  garage: '<path d="M14.5 6.5a4 4 0 0 0 5 5L10 21a2.1 2.1 0 0 1-3-3l9.5-9.5M14.5 6.5a4 4 0 0 1 4-3.5l-2.3 2.6 2.2 2.2L21 5.5a4 4 0 0 1-1.5 6"/>',
  staff: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3"/>',
  inventory: '<path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"/>',
  office: '<path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16"/>',
  lab: '<path d="M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 3h8M8 15h8"/>',
  setup: '<path d="M5 4v16M12 4v16M19 4v16M2.5 9h5M9.5 15h5M16.5 8h5"/>',
  trackside: '<path d="M3 20V10l9-5 9 5v10M7 20v-7h10v7M7 16h10"/>',
  home: '<path d="M3 11l9-8 9 8M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  person: '<path d="M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21a8 8 0 0 1 16 0"/>',
  quali: '<path d="M12 6a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15M12 9.5v4l2.5 2M9 2.5h6"/>',
  race: '<path d="M5 22V3M5 4h14l-3 4.5 3 4.5H5M9.5 4v9M14 4v9M5 8.5h11"/>',
};
import { readCloud, readLocal, write } from './store.ts';
import { ensureWorld } from '../world/save.ts';
import { HEAVY, noteClashes } from '../world/rival.ts';
import { createPhone } from './phone.ts';
import { EXCHANGES, afterRace } from '../world/calls.ts';
import { bondOf } from '../world/people.ts';
import { incidents, worst } from '../race/judge.ts';
import * as cheats from '../world/cheats.ts';
import { addRepairs, ensureAssets, ensureEcon, nextBill, settleTerms, syncMoney, accessOf, crewOf, payDay, raceFacts, reportLine, moneyWarnings, endingDeals } from '../world/finance.ts';
import { createCompare, withPart } from './compare.ts';
import { createFinance } from './financeWin.ts';
import { ASSIST_MODELS, FRAME_MODELS } from '../core/models.ts';
import { CATALOGUE, TEST_CASH, required, aeroPart, UPKEEP, buyMissing, buyOne, lockReason, chassisPart, controlPart, costOf, emitterPart, enginePart, money, runningPerRace, shortfall, priceOf, stockOf, unrunnable } from '../core/parts.ts';
import { forfeitRound, playRound } from '../world/simulate.ts';
import { completeTransition, playerOffer, prepareTransition } from '../world/transition.ts';
import { advance, configOf, currentSeason, nextRound, playerLeague, startSeason, weekendOf } from '../world/advance.ts';
import { gridFromTimes, rivalQualifying } from '../world/qualifying.ts';
import { formatDay, leagueOf } from '../world/config.ts';
import { leagueStandings } from '../world/standings.ts';
import { fieldFromWorld, rivalCar } from '../world/field.ts';
import { hash } from '../world/rng.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** nothing kept in this browser: this may be somebody's first time, so the opening is offered once the account has been checked too */
const localAtStart = readLocal();
let save: SaveGame = ensureWorld(localAtStart ?? newSave());
let dirty = false, paused = false, inspect = false;
const build = () => save.career.team.entries[0].build;

async function start() {
  await Promise.race([Promise.all([document.fonts.load("italic 700 40px 'Chakra Petch'"), document.fonts.load("700 40px 'Chakra Petch'")]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  // the character models come first: every scene builds its people on them
  await loadAvatars().catch((e) => console.error('character models did not load', e));
  applyTokens(); const stage = createStage(), { renderer, scene, camera } = stage; (window as unknown as { __hover: unknown }).__hover = { renderer, scene };
  // the workshop has two presentations: the 3D diorama (default) and the older 2D illustrated room, switchable on the Saves page for comparison
  const art2d = workshopArt($('shop')), dio = createDiorama(scene, stage.key, build().number), home = createHome(scene);
  // the player's home: only reachable from the HQ, never from a race weekend. Self-contained: it does not touch the save or the season.
  let homeOn = false; const homeKeys = new Set<string>();
  let d3 = true; try { d3 = localStorage.getItem('hover.scene') !== '2d'; } catch { /* storage may be unavailable */ }
  const shop = {
    update: (t: number) => (d3 ? dio.update(t) : art2d.update(t)), sun: (t: number) => (d3 ? dio.sun(t) : art2d.sun(t)),
    setMood: (m: Parameters<typeof art2d.setMood>[0]) => { art2d.setMood(m); dio.setMood(m); }, gesture: (g: Parameters<typeof art2d.gesture>[0]) => { art2d.gesture(g); dio.gesture(g); },
    look: (to: LookTarget, now: number, secs?: number) => { if (d3) dio.look(to, now, secs); else art2d.look(to, now, secs); }, focus: (on: boolean, snap?: boolean) => art2d.focus(on, snap),
    aside: (on: boolean) => { art2d.aside(on); dio.aside(on); }, newVisit: (seed: number, now: number) => { art2d.newVisit(seed, now); dio.newVisit(seed, now); }, reduce: (on: boolean) => { art2d.reduce(on); dio.reduce(on); },
    hasCat: () => !d3 && art2d.hasCat(), headX: () => art2d.headX(),
  };
  const hot0: Record<string, [string, string]> = {}; for (const id of ['hot-track', 'hot-standings', 'hot-configure', 'hot-report']) { const h = $(id); hot0[id] = [h.style.getPropertyValue('--x'), h.style.getPropertyValue('--y')]; }
  let car: CarModel | null = null, t = 0, yaw = 0.72, pitch = 0.27, dist = 9.4, spin = true, carYaw = 0.8;
  const rebuild = () => { car?.dispose(); if (car) scene.remove(car.group); car = buildCar(build()); scene.add(car.group); car.update(t, 1, drive()); };
  Object.assign((window as unknown as { __hover: object }).__hover, { orbit: (y: number, p: number, d: number) => { yaw = y; pitch = p; dist = d; spin = false; }, fz: (v: number | null) => dio._fz(v), proj: (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z).project(camera), r = renderer.domElement.getBoundingClientRect(); return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height]; }, venue: (v: 'hq' | 'circuit') => { dio.setVenue(v); modeUi(); }, skip: (n: number) => { t += n; }, visit: (seed: number) => shop.newVisit(seed, t), reduce: (on: boolean) => shop.reduce(on), look: (to: LookTarget) => shop.look(to, t), focus: (on: boolean) => shop.focus(on, true), home: () => home, decor: () => decor, raceScene: () => race?.scene ?? null, raceView: () => race?.view ?? null, raceCamera: () => race?.camera ?? null }); // test hooks
  let race: ReturnType<typeof startRace> | null = null;
  const input = createInput({ ride: () => { if (race) return race.cycleRide(nextRide); save.settings.rideHeight = nextRide(save.settings.rideHeight); markDirty(); hud(); }, pause: () => setPause(!paused), paused: () => paused, pit: () => race?.togglePit() });
  // the Handbook holds the game still while it is open, and gives it back as it found it
  const book = createHandbook({
    save: () => save, write: () => void doSave(), replay: () => startStory(), racing: () => !!race, rivalFace: () => { const b = save.world?.rivalId ? save.world.bonds?.[save.world.rivalId] : null; return rivalFace(b && b.feel.resentment >= 55 ? 'angry' : 'calm'); },
    opened: () => { paused = true; race?.pause(true); input.clear(); homeKeys.clear(); },
    closed: () => { if ($('pause').hidden) { paused = false; race?.pause(false); } else $('resume').focus(); },
  });
  const drive = () => ({ ride: save.settings.rideHeight, ...input.read(), parked: !inspect });

  function setPause(v: boolean) { if (v && !$('newcareer').hidden) return; paused = v; race?.pause(v); $('quit').hidden = !race; $('pause').hidden = !v; input.clear(); document.body.classList.toggle('paused', v); if (v) $('resume').focus(); else (document.activeElement as HTMLElement | null)?.blur(); }
  function markDirty() { dirty = true; $('savestate').textContent = 'Unsaved changes'; settleTerms(save); moneyTick(); showCash(); }
  // what has happened to the deals, until the Sponsors window has shown it
  let moneyNews: string[] = [];
  function moneyTick() {
    queueMicrotask(() => checkFolded());
    const out = syncMoney(save); if (!out.length) return;
    moneyNews.push(...out); say({ text: out.join(' '), mood: 'focused', gesture: 'nod' }, { look: 'viewer' });
  }
  const assets = () => ensureAssets(save);
  const partsReady = () => { const ac = accessOf(save); return !shortfall(build(), stockOf(assets().owned, ac)).length && !unrunnable(build(), ac).length; };
  /** at a race weekend: the team has travelled and the round has not been run. The scene is then the trackside garage, at every stage of the weekend. */
  let awayAtHq = false; // testing: looking round the HQ during a weekend (nothing in the season changes)
  const atEvent = () => !awayAtHq && atWeekend();
  const atWeekend = () => { const w = save.world; return !!w && currentSeason(w).phase === 'atEvent' && !!nextRound(w); };
  function showCash() { const c = assets().cash, e = $('cashnow'); e.textContent = money(c); e.classList.toggle('neg', c < 0); if (panel === 'store') renderStore(); if (fin.isOpen()) fin.render(); if (spons.isOpen()) spons.render(); $('sponsorbtn').classList.toggle('alert', spons.attention()); }
  /** the car can only be approved once every part on it is owned; the configurator shows what is missing */
  function updateApprove() { const ok = partsReady(); for (const id of ['approve', 'wk-ai']) $<HTMLButtonElement>(id).disabled = !ok; $('wk-note').textContent = ok ? [wkBase, ...moneyWarnings(save)].join(' ') : 'Not ready: this car has parts that are not bought yet. Open Configure car and press Buy and fit.'; }
  let wkBase = '';
  function hud() {
    const b = build(), p = PANELS[b.mount];
    $('ride').textContent = save.settings.rideHeight === 'medium' ? 'mid' : save.settings.rideHeight; document.querySelectorAll<HTMLButtonElement>('#rides button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === save.settings.rideHeight)));
    $('facts').innerHTML = '';
    const aeroOn = Object.entries(b.aero).filter(([, on]) => on).map(([k]) => k);
    for (const [k, v] of [
      ['Car', `#${b.number}, ${chassisPart(b).name} (${CHASSIS[b.chassis]})`], ['Finish', b.finish === 'league1' ? 'League One' : 'Feeder league'], ['Livery', LIVERIES[b.livery]?.name ?? b.livery], ['Engine mount', MOUNTS[b.mount]],
      ['Engines', [enginePart(b, 0), enginePart(b, 1)].map((p) => p.name).join(' and ')], ['Emitters', `${b.emitters} x ${emitterPart(b).name}`], ['Control surfaces', controlPart(b).name], ['Aero', aeroOn.length ? aeroOn.map((k) => aeroPart(b, k as keyof typeof b.aero).name.toLowerCase()).join(', ') : 'None fitted'],
      ['Construction', b.frame ? FRAME_MODELS[b.frame].name : 'Standard'], ['Driver assists', b.assist ? ASSIST_MODELS[b.assist].name : 'Built-in'], ['Maintenance', UPKEEP[b.upkeep ?? 'full'].name],
      ['Side protection', p.text], ['Cooling', `${ENGINES[b.engines[0]].teuPerEngine + ENGINES[b.engines[1]].teuPerEngine} Thermal Exchanger Units fitted`], ['Lift', `${b.emitters} matched emitters`],
    ]) {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; $('facts').append(dt, dd);
    }
  }

  // ---- workshop: the scene is the interface. Hotspots in the room open slide-out panels; the mechanic reacts.
  const bubble = $('bubble'), chatter = createChatter(); let bubbleTimer = 0;
  let nextMutter = 40, panel: 'configure' | 'report' | 'store' | null = null;
  const rm = matchMedia('(prefers-reduced-motion: reduce)'); shop.reduce(rm.matches); rm.addEventListener('change', () => shop.reduce(rm.matches));
  /** `look`: what the mechanic glances at while she speaks; `talk`: reserved for a true interactive conversation (the scene pushes in on her). Nothing uses it yet: one-liners and mutters never take over the scene. */
  type SayOpts = { look?: LookTarget; talk?: boolean };
  let unsaid: [Line, SayOpts] | null = null; // said while the player is somewhere else (or the car is being configured, and she is out of the picture): kept for when they are next in the garage
  /** she only speaks to someone who is in the garage with her: not from across the facility */
  const inGarage = () => !race && !homeOn && !after && (!d3 || roomNow === 'garage');
  let wasInGarage = false, greetAt = 0;
  const say = (l: Line, o: SayOpts = {}) => {
    if (inspect || !inGarage()) { unsaid = [l, o]; return; }
    shop.setMood(l.mood); shop.gesture(l.gesture); if (o.look) shop.look(o.look, t); if (o.talk && !panel) shop.focus(true); bubble.textContent = l.text; placeBubble(); bubble.classList.add('show');
    clearTimeout(bubbleTimer); bubbleTimer = window.setTimeout(() => { bubble.classList.remove('show'); shop.setMood('focused'); shop.focus(false); }, Math.min(9000, 3800 + l.text.length * 45));
  };
  /** the bubble sits just over her head, wherever she is on screen */
  function placeBubble() {
    const q = d3 ? dio.project(camera, dio.headWorld()) : { x: shop.headX(), y: 30 };
    bubble.style.left = `${Math.max(10, Math.min(90, q.x)).toFixed(1)}%`; bubble.style.top = `${Math.max(20, Math.min(92, q.y - 1)).toFixed(1)}%`;
  }
  // race damage the garage has just put right, waiting for the player to be in the garage to hear about it
  let pendingRepair: Broken | null = null, seenFor = 0;
  function noteRepair(d: Damage) { const b = brokenParts(d); if (b.emitters || b.lost.length || b.hurt.length || b.control || b.engines) pendingRepair = mergeBroken(pendingRepair, b); }
  const cmp = createCompare((b) => { const ac = accessOf(save); return { cost: costOf(shortfall(b, stockOf(assets().owned, ac)), ac), running: runningPerRace(b, ac.cuts) }; });
  const portraits = createPortraits(renderer);
  const spons = createSponsors({
    save: () => save,
    changed(said) { markDirty(); refresh(); updateIfAway(); if (said) say({ text: said, mood: 'focused', gesture: 'nod' }, { look: 'viewer' }); },
    news: () => moneyNews, seen: () => (moneyNews = []),
    face: portraits,
  });
  const rivalLook = () => (save.story?.rivalLook ? readLook(save.story.rivalLook) : RIVALS[0].look);
  const rivalFace = (mood: 'angry' | 'calm') => { const l = rivalLook(); return portraits.person(`${JSON.stringify(l)}|${mood}`, l, mood === 'angry' ? 'unimpressed' : 'pleased'); };
  const phone = createPhone({
    save: () => save, changed: () => { markDirty(); ringMark(); },
    look: (who) => (who === 'rival' ? rivalLook() : who === 'owner' ? OWNER_LOOK : undefined),
    still: (who) => (who === 'rival' ? rivalFace('calm') : portraits.person(`call:${who}`, who === 'owner' ? OWNER_LOOK : readLook(null), 'pleased')),
    opened: () => { input.clear(); homeKeys.clear(); }, closed: () => ringMark(),
  });
  // debug: the Quaternius trial character (files in models/, fetched only when looked at)
  const trial = createTrial({ look: () => (save.look ? readLook(save.look) : readLook(null)), opened: () => { input.clear(); homeKeys.clear(); }, closed: () => ringMark(), call: () => phone.trialCall() });
  /** the phone button says when someone is trying to reach you */
  function ringMark() {
    const n = phone.waiting(), b = $('phonebtn'), badge = b.querySelector('b')!;
    b.classList.toggle('alert', n > 0); badge.hidden = n < 2; badge.textContent = String(n);
    b.setAttribute('aria-label', n ? `Phone: ${n === 1 ? 'someone is calling' : `${n} calls waiting`}` : 'Phone');
  }
  $('phonebtn').onclick = () => { $('phonebtn').blur(); phone.open(); };
  const updateIfAway = () => { if (atEvent()) updateApprove(); };
  const openSponsors = () => { fin.close(); spons.open(); };
  const fin = createFinance({
    assets, build: () => build(), bill: () => nextBill(save), cuts: () => accessOf(save).cuts, openSponsors,
    income() { const e = ensureEcon(save); return { fees: e.contracts.reduce((x, c) => x + c.fee, 0), deals: e.contracts.length, owed: e.loan?.owed ?? 0 }; },
  });
  const garage = buildGarage($('garage'), {
    cmp, build,
    access: () => accessOf(save), owned: () => stockOf(assets().owned, accessOf(save)), indebted: () => !!ensureEcon(save).loan,
    unlockAll(on) { save.unlockAll = on || undefined; markDirty(); refresh(); updateApprove(); },
    replace(b, label, id) { save.career.team.entries[0].build = b; markDirty(); refresh(); say(chatter.react('preset', label, id), { look: 'car' }); },
    changed(label, kind, value) { markDirty(); refresh(); say(chatter.react(kind, label, value), { look: 'car' }); },
    plan() {
      const a = assets(), ac = accessOf(save), banned = unrunnable(build(), ac), list = shortfall(build(), stockOf(a.owned, ac)).filter((x) => !banned.includes(x.part));
      const lines = [...list.map((x) => { const why = lockReason(x.part, ac); return { text: `${x.qty} x ${x.part.name}`, cost: priceOf(x.part, ac) * x.qty, locked: why ? lockText(x.part, why) : undefined }; }), ...banned.map((p) => ({ text: p.name, cost: 0, locked: lockText(p, 'sponsor') }))];
      return { lines, cost: costOf(list, ac), cash: a.cash, ready: !lines.length, running: runningPerRace(build(), ac.cuts) };
    },
    buy() {
      const r = buyMissing(assets(), build(), save.world?.day ?? 0, accessOf(save));
      if (r.locked) return;
      if (!r.ok) { say({ text: `We are ${money(r.short)} short for that lot.`, mood: 'unimpressed', gesture: 'nod' }, { look: 'viewer' }); return; }
      markDirty(); refresh(); updateApprove(); if (r.bought) say({ text: 'Ordered and fitted. The car is ready to go.', mood: 'pleased', gesture: 'nod' }, { look: 'car' });
    },
  });
  const refresh = () => { garage.sync(); hud(); rebuild(); showCash(); if (atEvent()) updateApprove(); };
  $('talk').onclick = () => { say(chatter.poke(), { look: 'viewer' }); $('talk').blur(); };

  // ---- slide-out panels (one at a time): configure car, build report
  const drawer = $('drawer');
  function openPanel(p: typeof panel) {
    panel = panel === p ? null : p; shop.focus(false);
    drawer.classList.toggle('open', !!panel); drawer.toggleAttribute('inert', !panel); $('shop').classList.toggle('aside', !!panel); shop.aside(!!panel);
    setInspect(panel === 'configure' || (inspect && panel === 'report'));
    $('garage').hidden = panel !== 'configure'; $('reportbody').hidden = panel !== 'report'; $('storebody').hidden = panel !== 'store'; $('drawer-title').textContent = panel === 'report' ? 'Build report' : panel === 'store' ? 'Parts store' : 'Configure car'; if (panel === 'store') renderStore();
    $('hot-store').setAttribute('aria-pressed', String(panel === 'store'));
    resize();
    $('hot-configure').setAttribute('aria-pressed', String(panel === 'configure'));
    for (const id of ['hot-report', 'dk-report']) $(id).setAttribute('aria-pressed', String(panel === 'report'));
  }
  const tap = (id: string, f: () => void) => ($(id).onclick = () => { f(); $(id).blur(); });
  tap('hot-configure', () => openPanel('configure')); tap('hot-report', () => openPanel('report')); tap('dk-report', () => openPanel(panel === 'report' ? 'configure' : 'report')); tap('dk-exit', () => openPanel(null)); tap('drawer-x', () => openPanel(panel));
  tap('hot-track', () => { openPanel(null); raceWeekend(); }); tap('hot-standings', () => openStandings()); tap('stand-x', () => closeStandings()); tap('hot-store', () => openPanel('store')); tap('hot-fin', () => fin.open()); $('cashnow').onclick = () => { fin.toggle(); $('cashnow').blur(); }; tap('sponsorbtn', openSponsors);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || !spons.isOpen()) return; e.stopImmediatePropagation(); e.preventDefault(); spons.close(); }, true);
  $('standwin').addEventListener('pointerdown', (e) => { if (e.target === e.currentTarget) closeStandings(); });
  addEventListener('keydown', (e) => { if ($('standwin').hidden || (e.code !== 'Escape' && e.code !== 'KeyP')) return; e.stopImmediatePropagation(); e.preventDefault(); if (e.code === 'Escape') closeStandings(); }, true);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || !fin.isOpen()) return; e.stopImmediatePropagation(); e.preventDefault(); fin.close(); }, true);

  /** the parts store (inventory room): the whole catalogue with what the team owns and what each part costs; also the recent money log */
  const storeOpen = new Set<string>(['chassis']);
  function renderStore() {
    const a = assets(), box = $('storebody'), b = build(), used = (id: string) => (id in required(b) ? required(b)[id] : 0); box.textContent = '';
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', x = '') => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
    const head = mk('p', 'cash', `Cash ${money(a.cash)}. Running cost about ${money(runningPerRace(b, accessOf(save).cuts))} per race, billed each quarter. `); const fb = mk('button', '', 'Open finances'); fb.onclick = () => fin.open(); head.append(fb); box.append(head);
    const SLOTS: [string, string][] = [['chassis', 'Chassis'], ['frame', 'Construction'], ['engine', 'Engines'], ['control', 'Control surfaces'], ['emitter', 'Emitters'], ['aero', 'Aero'], ['assist', 'Driver assists']];
    const ac = accessOf(save);
    for (const [slot, title] of SLOTS) {
      // each kind is a folding list: there are far too many parts to show at once
      const all = Object.values(CATALOGUE).filter((x) => x.slot === slot), sec = mk('details'); sec.open = storeOpen.has(slot);
      sec.append(mk('summary', '', `${title} (${all.filter((p) => !lockReason(p, ac)).length} of ${all.length} on sale to you)`)); sec.ontoggle = () => { if (sec.open) storeOpen.add(slot); else storeOpen.delete(slot); };
      for (const p of all) {
        const row = mk('div', 'prow'), nm = mk('span'), own = a.owned[p.id] ?? 0, fit = used(p.id), why = lockReason(p, ac);
        nm.append(document.createTextNode(p.name)); const sm = mk('small', '', `${money(priceOf(p, ac))}${slot === 'emitter' ? ' each' : ''} \u00b7 owned ${own}${fit ? `, ${fit} on the car` : ''}${p.life ? ` \u00b7 lasts ${p.life} races` : ''}${why ? ` \u00b7 ${lockText(p, why)}` : ''}`); nm.append(sm);
        const bt = mk('button', '', why ? 'Locked' : 'Buy 1'); bt.disabled = !!why || priceOf(p, ac) > a.cash; bt.onclick = () => { if (buyOne(a, p.id, save.world?.day ?? 0, ac)) { markDirty(); refresh(); updateApprove(); } bt.blur(); };
        row.append(nm, mk('span'), bt); cmp.attach(row, () => { const cur = build(); return { title: p.name + (slot === 'engine' ? ' (as the left engine)' : ''), note: p.note, cur, cand: withPart(cur, p) }; }); sec.append(row);
      }
      box.append(sec);
    }
    box.append(mk('h3', '', 'Recent money'));
    const led = mk('div', 'ledger'); for (const l of a.ledger.slice(-6).reverse()) led.append(mk('span', '', `${l.text}: ${money(l.amount)}`)); if (!a.ledger.length) led.append(mk('span', '', 'Nothing yet.')); box.append(led);
  }
  // ---- room focus (3D diorama): the facility is seen whole; clicking a room frames it and brings up its hotspots. Back button, Esc or a click on empty ground pulls out again.
  type RoomId = NonNullable<ReturnType<typeof dio.focusedRoom>>;
  let roomNow: RoomId | null = null, roomHover: RoomId | null = null; const chipEls = new Map<string, HTMLButtonElement>();
  function setFocus(id: RoomId | null) {
    if (!d3) id = null;
    dio.focusRoom(id); roomNow = dio.focusedRoom(); $('shop').dataset.focus = roomNow ?? '';
    if (panel && roomNow !== (panel === 'store' ? 'inventory' : 'garage')) openPanel(null);
    const info = dio.rooms().find((r) => r.id === roomNow); $('roomtitle').textContent = info?.name ?? ''; $('roomback').hidden = !roomNow;
  }
  function buildChips() {
    const box = $('roomchips'); box.textContent = ''; chipEls.clear();
    for (const r of dio.rooms()) { const b = document.createElement('button'); b.className = 'roomchip'; b.textContent = r.name; b.onclick = () => { setFocus(r.id); b.blur(); }; b.onmouseenter = () => (roomHover = r.id); b.onmouseleave = () => (roomHover = null); chipEls.set(r.id, b); box.append(b); }
  }
  tap('roomback', () => setFocus(null));
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || race || paused || !inspect) return; e.stopImmediatePropagation(); e.preventDefault(); openPanel(null); }, true);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || race || after || !d3 || inspect || paused || !roomNow) return; e.stopPropagation(); e.preventDefault(); if (panel) openPanel(null); else setFocus(null); }, true);

  // ---- camera: the workshop pose (drag to turn the car on its cradles) or the free Inspect camera (drag to orbit, wheel to zoom, car hovers)
  const el = renderer.domElement;
  let drag: { x: number; y: number } | null = null;
  el.addEventListener('pointerdown', (e) => { if (race || paused || homeOn || after) return; drag = { x: e.clientX, y: e.clientY }; spin = false; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!drag || paused) return;
    if (inspect) { yaw -= (e.clientX - drag.x) * 0.008; pitch = Math.min(1.45, Math.max(-0.02, pitch + (e.clientY - drag.y) * 0.006)); } else carYaw += (e.clientX - drag.x) * 0.01;
    drag = { x: e.clientX, y: e.clientY };
  });
  let downAt: { x: number; y: number } | null = null; const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const HOTS = ['hot-track', 'hot-standings', 'hot-configure', 'hot-report', 'hot-store', 'hot-fin'];
  const overMech = (e: PointerEvent) => { if (!d3 || inspect || race || homeOn || after) return false; const b = el.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ndc, camera); return dio.pick(ray); };
  el.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  const rayAt = (e: PointerEvent) => { const b = el.getBoundingClientRect(); ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ndc, camera); return ray; };
  const roomAt = (e: PointerEvent): RoomId | null => (d3 && !inspect && !race && !homeOn && !after ? dio.pickRoom(rayAt(e)) : null);
  /** the button whose object is under the pointer (only buttons on screen count, so a click always does what a visible button says) */
  const hotAt = (e: PointerEvent): string | null => {
    if (!d3 || inspect || confP > 0 || race || homeOn || after) return null;
    const ids = HOTS.filter((id) => getComputedStyle($(id)).display !== 'none').map((id) => id.slice(4)), hit = dio.pickHot(rayAt(e), ids); return hit ? `hot-${hit}` : null;
  };
  const hover = (hot: string | null) => { for (const id of HOTS) $(id).classList.toggle('hov', id === hot); };
  el.addEventListener('pointermove', (e) => { if (drag) return; const rm = roomAt(e), hot = hotAt(e); hover(hot); roomHover = rm; el.style.cursor = hot || overMech(e) || (rm && rm !== roomNow) ? 'pointer' : ''; });
  el.addEventListener('pointerleave', () => hover(null));
  el.addEventListener('pointerup', (e) => {
    if (downAt && !race && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 5 && !paused) {
      const hot = hotAt(e); if (hot) { downAt = null; drag = null; hover(null); $(hot).click(); return; }
      const mech = overMech(e), rm = roomAt(e); if (mech && inGarage()) say(chatter.poke(), { look: 'viewer' }); // from the whole facility a click on her walks in to the garage instead
      if (d3 && !inspect) { if (rm && rm !== roomNow) setFocus(rm); else if (!rm && !mech && roomNow) setFocus(null); }
    }
    downAt = null; drag = null;
  });
  el.addEventListener('pointercancel', () => (drag = null));
  el.addEventListener('wheel', (e) => { if (race || paused || !inspect) return; e.preventDefault(); dist = Math.min(d3 ? 12 : 18, Math.max(6, dist + e.deltaY * 0.008)); }, { passive: false }); // the workshop's walls
  const rides = $('rides');
  function modeUi() {
    $('shop').dataset.gate = d3 ? '1' : '0'; if (!d3) setFocus(null); buildChips(); if (roomNow && !dio.rooms().some((r) => r.id === roomNow)) setFocus(null);
    $('ridegrp').hidden = !inspect; $('inspgrp').hidden = !inspect; $('hint').hidden = !inspect; $('shop').classList.toggle('inspect', inspect); dockUi();
    $('hint').innerHTML = 'Drag to orbit, scroll to zoom. <kbd data-key="forward">W</kbd> <kbd data-key="reverse">S</kbd> thrust, <kbd data-key="left">A</kbd> <kbd data-key="right">D</kbd> steer, <kbd data-key="ride">Space</kbd> ride height.';
    stage.hangar.visible = false; stage.catcher.visible = (inspect || !d3) && !homeOn; stands.visible = !inspect && !homeOn; dio.show(d3 && !(inspect && confP >= 1) && !homeOn); home.show(homeOn); $('shop').classList.toggle('home', homeOn); $('homeui').hidden = !homeOn; $('gohome').hidden = homeOn || inspect || !d3 || dio.venue() !== 'hq'; if (car) car.group.visible = !homeOn; $('shop').classList.toggle('d3', d3); const sc = stage.key.shadow.camera as THREE.OrthographicCamera, sz = homeOn ? home.shadowHalf + 1 : d3 && !inspect ? (dio.venue() === 'circuit' ? 24 : [14, 17, 20, 22, 24][dio.level()]) : 6; Object.assign(sc, { left: -sz, right: sz, top: sz, bottom: -sz }); sc.updateProjectionMatrix(); stage.key.shadow.normalBias = d3 && !inspect ? 0.07 : 0.02; stage.key.shadow.bias = d3 && !inspect ? -0.0008 : -0.0004; stage.key.position.copy(LIGHT_DIR).multiplyScalar(homeOn ? 14 * Math.max(1, home.shadowHalf / 8) : d3 && !inspect && dio.level() > 2 ? 36 : 11); stage.key.shadow.map?.dispose(); stage.key.shadow.map = null; resize();
  }
  /** the dock shows only when it has something to offer: the weekend's buttons in the trackside garage, or the configure view's */
  function dockUi() { const ev = atEvent(); $('wkgrp').hidden = !ev || inspect; $('dock').hidden = !ev && !inspect; }
  // confP: 0 = the garage, 1 = just the car
  let confP = 0, sideK = 0;
  function setInspect(v: boolean) {
    if (v === inspect) return; inspect = v; shop.focus(false, true);
    if (v) { spin = true; yaw = DIO.az; pitch = 0.3; dist = 9.4; bubble.classList.remove('show'); hover(null); }
    modeUi();
  }
  // decorating: the home's layout lives in the save (save.home), so every edit marks the save as changed
  const decor = createDecor({ home, el, camera, root: $('decor'), layout: () => home.layout, commit: (l) => { const h = readHomes(save.home); h.by[l.flat] = l; h.at = l.flat; save.home = h; markDirty(); home.apply(l); }, switchHome: (flat) => { const h = readHomes(save.home); h.at = flat; save.home = h; markDirty(); home.apply(h.by[flat] ?? defaultHome(flat)); $('hometitle').textContent = home.plan.name; modeUi(); }, setOpen: (on) => { $('shop').classList.toggle('deco', on); $('homedeco').textContent = on ? 'Done' : 'Decorate'; } });
  const creator = createCreator({ home, el, root: $('creator'), commit: (l) => { save.look = l; markDirty(); }, setOpen: (on) => { $('shop').classList.toggle('char', on); } });
  tap('homechar', () => { if (creator.active()) creator.close(); else { if (decor.active()) decor.close(); creator.open(); } });
  const setHome = (on: boolean) => { if (!on) { creator.close(); homePrompt = ''; $('homeprompt').hidden = true; } if (on && (dio.venue() !== 'hq' || inspect)) return; if (on) confP = 0; if (!on) decor.close(); homeOn = on; homeKeys.clear(); if (on) { setFocus(null); home.setLook(readLook(save.look)); { const h = readHomes(save.home); home.apply(h.by[h.at] ?? defaultHome(h.at)); $('hometitle').textContent = home.plan.name; } } modeUi(); };
  tap('homedeco', () => { if (decor.active()) decor.close(); else decor.open(); });
  let homePrompt = ''; tap('homeprompt', () => home.interact());
  tap('gohome', () => setHome(true)); tap('homeback', () => setHome(false));
  // while at home the walking keys belong to the avatar, not to the car controls (capture phase, so the car input never sees them); Esc goes back to the HQ
  const WALKKEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];
  addEventListener('keydown', (e) => { if (!homeOn || paused) return; if (creator.active()) { if (creator.key(e.code) || WALKKEYS.includes(e.code) || e.code === 'KeyE') { e.stopImmediatePropagation(); e.preventDefault(); } return; } if (decor.active()) { if (decor.key(e.code) || WALKKEYS.includes(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); } return; } if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); setHome(false); return; } if (e.code === 'KeyE') { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) home.interact(); return; } if (WALKKEYS.includes(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); homeKeys.add(e.code); } }, true);
  addEventListener('keyup', (e) => { homeKeys.delete(e.code); }, true); addEventListener('blur', () => homeKeys.clear());
    for (const r of ['low', 'medium', 'high'] as const) { const b = document.createElement('button'); b.dataset.r = r; b.textContent = r === 'medium' ? 'Mid' : r[0].toUpperCase() + r.slice(1); b.onclick = () => { save.settings.rideHeight = r; markDirty(); hud(); b.blur(); }; rides.append(b); }

  // ---- views
  /** back to the workshop scene from wherever the player was; `entering` starts a new visit to it */
  function show() { $('shopcar').prepend(el); weekendUi(); resize(); }
  // scene changes cover the screen with an ink sweep (a plain cut under reduced motion); the swap happens while it is covered
  const ink = $('ink'); let routing = false;
  function sweep(swap: () => void) {
    if (routing) return;
    if (rm.matches || !ink.animate) { swap(); return; }
    routing = true; const at = (x: string) => `translateX(${x}) skewX(-14deg)`;
    ink.animate([{ transform: at('-120%') }, { transform: at('0%') }], { duration: 230, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'forwards' });
    setTimeout(() => { swap(); ink.animate([{ transform: at('0%') }, { transform: at('120%') }], { duration: 270, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }); }, 240);
    setTimeout(() => { ink.getAnimations().forEach((a) => a.cancel()); routing = false; }, 540);
  }

  // ---- season: the championship decides the order of events; the player decides when to move on
  function seasonRound() {
    const w = save.world!, nr = nextRound(w)!, yr = currentSeason(w).year, lid = playerLeague(w), layout = CIRCUITS.find((c) => c.id === nr.round.circuit) ?? KESTREL, seed = hash(w.seed, currentSeason(w).year, nr.round.id) & 0x7fffffff || 1;
    const index = save.career.adapt?.index ?? 0, wk = weekendOf(currentSeason(w), nr.round.id), field = fieldFromWorld(w, lid, seed, clone(build()), index, 11, wk?.quali?.order, layout.id);
    const me = save.career.driver.id, grid = wk?.quali ? wk.quali.order.indexOf(me) + 1 : 0, mine = field.field.find((f) => f.name === 'You'); if (mine) mine.entry.crew = crewOf(save);
    return { layout, laps: (window as unknown as { __hover: { laps?: number } }).__hover.laps ?? nr.round.laps, seed, index, field, season: { onRace: ({ order, dnf, repairs, dmg, sim }: { order: string[]; dnf: string[]; repairs?: { cost: number; pits: number }; dmg?: Damage; sim?: RaceState }) => {
      if (dmg) noteRepair(dmg);
      const table = () => leagueStandings(save.world!, currentSeason(save.world!), lid), had = table().find((x) => x.driverId === me)?.points ?? 0;
      const r = playRound(save.world!, { [lid]: { order, dnf } }); save.world = r.world; if (sim) { noteClashes(save.world, me, sim.events); const rid = save.world.rivalId!, theirs = order.indexOf(rid) + 1;
        afterRace(save.world, { circuit: layout.name, round: nr.round.name, together: sim.cars.some((c) => c.id === rid) ? { incident: worst(incidents(sim.events, me, rid)), watched: sim.watched, place: order.indexOf(me) + 1 || null, theirPlace: theirs || null } : null }); }
      const fixed = repairs && repairs.cost > 0 ? addRepairs(save, yr, nr.round.id, repairs.cost) : { billed: 0, covered: 0 };
      const pay = sim ? payDay(save, nr.round.id, raceFacts(sim, me, grid || sim.cars.length), yr) : null; markDirty();
      const rows = leagueStandings(r.world, currentSeason(r.world), lid), at = rows.findIndex((x) => x.driverId === me);
      if (sim) { // kept for the scene after the race
        const w = r.world, place = order.indexOf(me) + 1, rid = w.rivalId, rc = sim.cars.find((c) => c.id === rid), mc = sim.cars.find((c) => c.id === me), total = (c: typeof rc) => (c?.finished ? c.lapTimes.reduce((a, b) => a + b, 0) : null), mine2 = total(mc), theirs = total(rc);
        const rp = rid ? order.indexOf(rid) + 1 : 0;
        pendingAfter = { dmg: dmg ?? null, f: {
          place: place || null, start: grid || sim.cars.length, of: sim.cars.length, round: nr.round.name, circuit: layout.name, seed: yr * 100 + configOf(w).calendar.findIndex((x) => x.id === nr.round.id),
          top: order.slice(0, 3).map((id) => ({ id, name: w.drivers[id]?.name ?? '', you: id === me, rival: id === rid })),
          rival: rid && rc ? { name: w.drivers[rid].name, place: rp || null, gap: mine2 !== null && theirs !== null ? mine2 - theirs : null, clashed: sim.events.some((e) => e.kind === 'contact' && e.cars.includes(me) && e.cars.includes(rid) && Number(e.detail) >= HEAVY) } : null,
          damage: dmg ? describe(dmg, build()) : [], repairs: fixed.billed, covered: fixed.covered, pits: repairs?.pits ?? 0, money: pay?.lines ?? [], total: pay?.total ?? 0, notes: pay?.notes ?? [],
          champ: { pos: at + 1, of: rows.length, points: rows[at].points, gained: rows[at].points - had }, seasonOver: currentSeason(r.world).status === 'complete',
        } };
      }
      return `${pay ? `${reportLine(pay)} ` : ''}${repairs && (repairs.pits || repairs.cost) ? `Pit stops: ${repairs.pits}. Repairs ${money(repairs.cost)}${fixed.covered ? `, of which your cover pays ${money(fixed.covered)}` : ''}. ${fixed.billed ? `${money(fixed.billed)} goes on the quarterly bill. ` : ''}` : ''}Championship: ${rows[at].points} points, ${ord(at + 1)} of ${rows.length}.${currentSeason(r.world).status === 'complete' ? ' That was the last round of the season.' : ''}`;
    } } };
  }
  // ---- after the race: the podium for a top-three finish, the trackside garage otherwise. Nothing to do but watch, then go home.
  let pendingAfter: { f: AfterFacts; dmg: Damage | null } | null = null, after: { f: AfterFacts; podium: Podium | null } | null = null, cheers: HTMLAudioElement[] = [];
  const panelAfter = createAfterPanel($('shop'), () => sweep(closeAfter));
  function openAfter(f: AfterFacts, dmg: Damage | null) {
    closeAfter(true);
    const w = save.world!, me = save.look ? readLook(save.look) : readLook(null), rival = save.story?.rivalLook ? readLook(save.story.rivalLook) : RIVALS[0].look;
    const names: Record<Speaker, string> = { owner: 'Team owner', mechanic: 'Lead mechanic', rival: f.rival?.name ?? 'Rival' };
    clearScreen(); document.body.classList.add('aftering'); bubble.classList.remove('show'); show(); modeUi();
    let podium: Podium | null = null;
    if (setting(f) === 'podium') {
      const roles = ['first', 'second', 'third'] as const, guests: PodiumGuest[] = f.top.map((d, i) => ({ role: roles[i] as PodiumRole, look: d.you ? me : d.rival ? rival : strangerLook(d.id) }));
      guests.push({ role: 'owner', look: OWNER_LOOK }, { role: 'mechanic' });
      if (rivalMood(f) && !f.top.some((d) => d.rival)) guests.push({ role: 'rival', look: rival });
      podium = createPodium(f.place === 1 ? 'Winner' : 'Podium', `${f.round}  ·  ${f.circuit}`, guests, f.place === 1, f.top.map((d) => (d.you ? 'You' : d.name.split(' ').pop()!))); scene.add(podium.group);
      if (prefs.sound) cheers = [['applause', 0] as const, ...(f.place === 1 ? [['win', 0.7] as const] : [])].map(([n, v]) => { const a = new Audio(`sound/${n}.mp3`); a.volume = v; void a.play().catch(() => {}); return a; });
    } else {
      dio.setVenue('circuit'); modeUi(); setFocus('garage');
      dio.setGuests([{ who: 'owner', look: OWNER_LOOK }, ...(rivalMood(f) ? [{ who: 'rival' as const, look: rival }] : [])]);
      if (dmg) { car?.dispose(); if (car) scene.remove(car.group); car = buildCar(build(), dmg); scene.add(car.group); car.update(t, 1, drive()); } // the car as it came in
    }
    after = { f, podium }; panelAfter.open(f, names); resize();
  }
  /** `quiet` only clears up, without going anywhere */
  function closeAfter(quiet = false) {
    if (!after) return;
    after.podium?.dispose(); after = null; panelAfter.close(); dio.setGuests(null); document.body.classList.remove('aftering'); camera.clearViewOffset();
    for (const a of cheers) a.pause(); cheers = [];
    if (quiet) return;
    rebuild(); show(); shop.newVisit((Math.random() * 1e9) | 0, t); modeUi(); checkFolded(); ringAfter();
  }
  /** they chase you: home from a race, the phone starts ringing */
  function ringAfter() { ringMark(); } // it rings; picking it up is up to you
  /** a face and overalls for a driver we have no portrait of, the same every time for the same person */
  function strangerLook(id: string) {
    const h = (k: number, n: number) => (hash(k, 7, id) >>> 0) % n, f2 = h(1, 2) === 1, suits = [['#b8433a', '#7e2b25'], ['#2f7d6b', '#1e544a'], ['#6b55a8', '#47386f'], ['#c07a22', '#875314'], ['#3d6fb4', '#294d80'], ['#4a5262', '#2c3240']];
    const skin = SKIN_TONES[h(2, SKIN_TONES.length)].skin, suit = suits[h(3, suits.length)];
    return readLook({ body: f2 ? 'female' : 'male', build: ['slight', 'average', 'sturdy'][h(4, 3)], hair: (f2 ? ['bob', 'pony', 'bun', 'long'] : ['crop', 'side', 'quiff', 'curly'])[h(5, 4)], hairColour: HAIR_COLOURS[h(6, HAIR_COLOURS.length)].hair, skin, suit: suit[0], suitD: suit[1], beard: !f2 && h(8, 4) === 0 ? 'stubble' : 'none' });
  }
  const headPos = new THREE.Vector3();
  /** where a speaker's head is on screen, in percent */
  function speakerAt(who: Speaker) {
    if (!after) return null;
    let role: PodiumRole = who; if (who === 'rival') { const i = after.f.top.findIndex((d) => d.rival); if (i >= 0) role = (['first', 'second', 'third'] as const)[i]; }
    const p = after.podium ? after.podium.head(role, headPos) : dio.speaker(who, headPos);
    if (!p) return null; p.project(camera); return { x: (p.x * 0.5 + 0.5) * 100, y: (-p.y * 0.5 + 0.5) * 100 };
  }
  // ---- race weekend: garage approval, one flying qualifying lap, final approval, race. The championship fixes the order; the player chooses when to move on.
  const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
  const stageNow = () => { const w = save.world; if (!w) return null; const s = currentSeason(w), nr = nextRound(w); return nr ? weekendOf(s, nr.round.id)?.stage ?? null : null; };
  const circuitName = (id: string) => CIRCUITS.find((x) => x.id === id)?.name ?? id;
  /** The garage's line at a weekend: which round, where, and once qualifying is done, the grid. */
  function weekendNote() {
    const w = save.world!, nr = nextRound(w)!, wk = weekendOf(currentSeason(w), nr.round.id)!;
    let out = `${nr.round.name} of ${configOf(w, currentSeason(w)).calendar.length}: ${circuitName(nr.round.circuit)}. `;
    if (wk.quali) { const me = save.career.driver.id, t = wk.quali.times, o = wk.quali.order, pos = o.indexOf(me) + 1; return out + `Pole ${w.drivers[o[0]].name} ${fmt(t[o[0]])}. You ${Number.isFinite(t[me]) ? `${ord(pos)} (${fmt(t[me])})` : 'set no time and start last'}. Final changes, then race.`; }
    return out + 'One flying qualifying lap, no practice. Results are final.';
  }
  const qualiNext = () => stageNow() === 'garageQ' || stageNow() === 'qualifying';
  /** Which scene the garage is in (facility or trackside) and what the dock offers there. */
  function weekendUi() {
    const ev = atEvent();
    { const was = dio.venue(); dio.setVenue(ev ? 'circuit' : 'hq'); if (dio.venue() !== was) { modeUi(); setFocus(ev ? 'garage' : null); } else if (ev) setFocus('garage'); }
    dio.setContext({ garage: ev }); dockUi(); $('shop').dataset.event = ev ? '1' : '';
    $('hot-track').textContent = !save.world || nextRound(save.world) ? `Race weekend${save.world && nextRound(save.world) ? `: ${circuitName(nextRound(save.world)!.round.circuit)}` : ''}` : 'Season review';
    if (ev) { const q = qualiNext(); $('approve').textContent = q ? 'Confirm for qualifying' : 'Confirm for race'; wkBase = weekendNote(); updateApprove(); }
    drawStandings();
  }
  /** From the facility garage: travel to the next round, arriving straight in the trackside garage. */
  function raceWeekend() {
    const w = save.world; if (!w || simming) return;
    if (!nextRound(w)) { openStandings(); return; }
    if (awayAtHq) { awayAtHq = false; sweep(weekendUi); return; }
    if (atEvent()) { weekendUi(); return; }
    sweep(() => { save.world = advance(save.world!, { type: 'travelToNext' }).world; markDirty(); weekendUi(); });
  }
  /** Confirm signs the car off and goes straight out: drive it, watch the AI drive it, or have it worked out off-screen. */
  function startSession(mode: 'you' | 'ai' | 'sim') {
    if (!atEvent() || !partsReady() || simming) return;
    const st = stageNow(); if (st === 'garageQ' || st === 'garageR') { save.world = advance(save.world!, { type: 'approveCar' }).world; markDirty(); }
    openPanel(null); const q = stageNow() === 'qualifying';
    if (mode !== 'sim') go(mode === 'ai', true, q);
    else if (q) { const line = simulateQualifying(); weekendUi(); say({ text: line, mood: 'focused', gesture: 'nod' }, { look: 'viewer' }); }
    else simulateRound();
  }
  { let armed = 0; const lv = $('wkleave'), reset = () => { armed = 0; lv.textContent = 'Abandon the weekend'; lv.classList.remove('armed'); };
    lv.onclick = () => {
      if (!atEvent() || simming) return;
      if (!armed) { armed = window.setTimeout(reset, 5000); lv.textContent = 'Really forfeit this round? No points; the season moves on a week'; lv.classList.add('armed'); return; }
      clearTimeout(armed); reset(); save.world = forfeitRound(save.world!, save.career.driver.id).world; markDirty(); weekendUi();
      say({ text: 'We sat this one out. The season moves on.', mood: 'focused', gesture: 'nod' }, { look: 'viewer' });
    }; }
  $('wkcash').onclick = () => { const a = assets(); a.cash += TEST_CASH; a.ledger.push({ day: save.world?.day ?? 0, text: 'Testing: cash added', amount: TEST_CASH, kind: 'test' }); markDirty(); refresh(); $('wkcash').blur(); };
  tap('approve', () => startSession('you')); tap('wk-ai', () => startSession('ai')); 
  /** Records the player's qualifying lap (null = no time), works out every rival's lap, and sets the grid. Only ever once per weekend. */
  function recordQuali(time: number | null, repairs = 0): string {
    const w = save.world!, nr = nextRound(w)!; if (weekendOf(currentSeason(w), nr.round.id)?.stage !== 'qualifying') return '';
    const lid = playerLeague(w), me = save.career.driver.id, s = currentSeason(w), layout = CIRCUITS.find((c) => c.id === nr.round.circuit) ?? KESTREL;
    const track = createTrack(layout), parFor = (id: string) => parLap(track, rivalCar(w, lid, w.drivers[id].teamId!)), times = rivalQualifying(w, lid, nr.round.id, parFor, save.career.adapt?.index ?? 0, me); if (time != null && Number.isFinite(time)) times[me] = time;
    const order = gridFromTimes(s.grids[lid], times); save.world = advance(w, { type: 'recordQualifying', roundId: nr.round.id, order, times }).world; markDirty();
    const fixed = repairs > 0 ? addRepairs(save, s.year, nr.round.id, repairs) : { billed: 0, covered: 0 }; // the car is mended before the race, and the bill joins the round's repairs
    const mended = repairs > 0 ? ` Damage from the lap: ${money(repairs)}, repaired before the race. ${fixed.covered ? `Your cover pays ${money(fixed.covered)}. ` : ''}${fixed.billed ? `${money(fixed.billed)} goes on the quarterly bill.` : ''}` : '';
    const pos = order.indexOf(me) + 1; return (time == null ? 'No time set: you start last.' : `You start ${ord(pos)} of ${order.length}. Pole: ${w.drivers[order[0]].name}, ${fmt(times[order[0]])}.`) + mended;
  }
  /** The player's car alone: one flying lap with the AI at the wheel, run off-screen. No time (never finished) if it cannot complete the lap. */
  function simulateQualifying(): string {
    const rd = seasonRound(), me = rd.field.field.find((f) => f.name === 'You')!, track = createTrack(rd.layout), r = createRace({ format: { kind: 'qualifying', laps: 1, trackId: track.id }, cars: [me.entry], drivers: [me.driver], seed: rd.seed }, track), c = r.cars[0], ai = createAi(me.driver);
    setRide(c, save.settings.rideHeight); while (!c.finished && r.time < 300) step(r, [ai(r, c, 'balanced', STEP)]);
    noteRepair(c.dmg);
    return recordQuali(c.finished ? c.lapTimes[0] : null, repairPlan(me.entry.build, c.dmg).cost);
  }
  function simulateWeekend() {
    if (!atEvent() || !partsReady() || simming) return;
    openPanel(null);
    for (let i = 0; i < 3; i++) { const st = stageNow(); if (st === 'garageQ' || st === 'garageR') save.world = advance(save.world!, { type: 'approveCar' }).world; else if (st === 'qualifying') simulateQualifying(); }
    markDirty(); simulateRound();
  }

  // ---- championship: the monitor in the garage, and the panel it opens
  let qualiOpen = false, simming = false;
  /** the monitor on the wall always shows the panel as it looks up close (app/standscreen.ts) */
  function drawStandings() { if (save.world && $('standwin').hidden) renderSeason(); }
  // standK: 0 = the screen on the garage wall, 1 = up close. The page's panel (crisp text, the whole table) takes its place once it arrives.
  let standK = 0, standTo = 0, standFly = false;
  const standWin = $('standwin'), standBox = standWin.querySelector<HTMLElement>('.sw')!;
  const screen = standingsScreen(standBox, dio.screen, () => dio.screenChanged());
  /** where the flown screen ends up: the whole monitor for the 3D one, and the unseen panel over its picture */
  function fitStandings() {
    const c = el.getBoundingClientRect(), vh = innerHeight;
    let h = Math.min(c.height, vh) * 0.95, w = (h * SCREEN_W) / SCREEN_H; if (w > c.width * 0.96) { w = c.width * 0.96; h = (w * SCREEN_H) / SCREEN_W; }
    const x = c.left + (c.width - w) / 2, y = Math.max(4, Math.min(vh - h - 4, c.top + (c.height - h) / 2)), bx = (w * MON_BEZEL.x) / 2, by = (h * MON_BEZEL.y) / 2;
    Object.assign(standBox.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    return { x: (x - bx - c.left) / c.width, y: (y - by - c.top) / c.height, w: (w + 2 * bx) / c.width, h: (h + 2 * by) / c.height };
  }
  function openStandings(message = '') {
    if (!save.world) return; openPanel(null);
    const fresh = standWin.hidden || standTo === 0;
    standWin.hidden = false; standTo = 1; renderSeason(); if (message) $('s-note').textContent = message;
    if (!d3 || race || homeOn || el.getBoundingClientRect().width < 600) { standFly = false; standBox.removeAttribute('style'); standK = 1; standWin.className = 'plain arrived'; screen.update(false); return; }
    if (fresh) { standFly = true; standWin.className = 'fly'; bubble.classList.remove('show'); fitStandings(); }
    if (rm.matches) { standK = 1; standWin.className = 'fly arrived'; }
  }
  function closeStandings(now = false) {
    if (simming || standWin.hidden) return; standTo = 0;
    if (now || !standFly || rm.matches) { standK = 0; standWin.hidden = true; if (standFly) dio.flyMonitor(camera, 0, { x: 0, y: 0, w: 1, h: 1 }); standFly = false; return; }
    standWin.className = 'fly closing';
  }
  /** each frame the garage is drawn, after the camera is placed */
  function stepStandings(dt: number) {
    screen.update(!standWin.hidden && standFly);
    if (!standFly) return;
    standK = Math.max(0, Math.min(1, standK + (standTo ? dt : -dt) / 0.7));
    dio.flyMonitor(camera, standK, fitStandings());
    if (standTo && standK >= 1) standWin.className = 'fly arrived';
    if (!standTo && standK <= 0) { standWin.hidden = true; standFly = false; }
  }
  /** The panel: the league table, and at the end of a season the sprints and promotion decisions. */
  function renderSeason() {
    const w = save.world!, s = currentSeason(w), c = configOf(w, s), mine = playerLeague(w), lg = leagueOf(c, mine), nr = nextRound(w), acts = $('s-actions');
    $('s-head').textContent = `${lg.name} · Season ${s.year} · ${formatDay(c, w.day)}`; acts.textContent = ''; $('s-note').textContent = '';
    const add = (label: string, f: () => void, primary = false) => { const b = document.createElement('button'); b.textContent = label; if (primary) b.className = 'primary'; b.onclick = () => { f(); b.blur(); }; acts.append(b); };
    if (nr) $('s-next').textContent = `Next: ${nr.round.name} of ${c.calendar.length}, ${circuitName(nr.round.circuit)}, ${formatDay(c, nr.day)}.`;
    else {
      const tr = s.transition, nm = (id: string) => w.teams[id].name, nextLg = c.leagues.find((l) => l.tier === lg.tier + 1), upLg = c.leagues.find((l) => l.tier === lg.tier - 1), meId = w.drivers[save.career.driver.id].teamId!;
      const go2 = (accept?: boolean) => { save.world = completeTransition(save.world!, accept).world; save.career.league = playerLeague(save.world); markDirty(); weekendUi(); renderSeason(); };
      if (s.status !== 'complete') $('s-next').textContent = 'Your championship is complete. Waiting on the other leagues.';
      else if (!tr) {
        $('s-next').textContent = `Season ${s.year} is complete: every league has finished its calendar.`; $('s-note').textContent = 'Next the best of each league race promotion sprints, and promotion offers and relegations are decided. The sprints are simulated for now; your own sprints become real races with the race-weekend stage.';
        add('Run the promotion sprints', () => { save.world = prepareTransition(save.world!).world; markDirty(); renderSeason(); }, true);
      } else {
        const offer = playerOffer(w), relegated = (tr.relegations[mine] ?? []).includes(meId), list = tr.offers.filter((o) => o.leagueId === mine).map((o) => `${o.rank}. ${nm(o.teamId)} (${o.pathway})`).join('; ');
        $('s-next').textContent = `Promotion sprints are done. ${offer ? `Your team has a promotion offer to ${upLg?.name ?? 'the next league'} (${offer.pathway}).` : relegated ? `Your team finished in the relegation places and drops to ${nextLg?.name ?? 'the next league'}. Your team and car stay with you.` : 'No promotion offer for your team this year, and no relegation: you stay.'}`;
        const ending = endingDeals(save);
        $('s-note').textContent = `Offers in ${lg.name}: ${list || 'none'}. Main teams accept promotion; background teams never move.${ending.names.length ? ` Deals that end when the new season starts: ${ending.names.join(', ')}.${ending.parts.length ? ` You will lose: ${ending.parts.join(', ')}.` : ''}` : ''}`;
        if (offer) { add(`Accept promotion to ${upLg?.name}`, () => go2(true), true); add(`Stay in ${lg.name}`, () => go2(false)); }
        else add('Begin the next season', () => go2(), true);
      }
    }
    const rows = leagueStandings(w, s, mine), me = rows.findIndex((r) => r.driverId === save.career.driver.id), tbl = $<HTMLTableElement>('s-table'); tbl.textContent = '';
    const head = tbl.insertRow(); ['Pos', 'Driver', 'Team', 'Pts', 'Wins'].forEach((t) => { const th = document.createElement('th'); th.textContent = t; head.append(th); });
    rows.forEach((r, i) => { const tr = tbl.insertRow(); if (i === me) tr.className = 'me'; [String(i + 1), i === me ? 'You' : w.drivers[r.driverId].name, w.teams[r.teamId].name, String(r.points), String(r.wins)].forEach((t) => { tr.insertCell().textContent = t; }); });
  }

  /** Runs the whole round off-screen with the AI in every seat, the player's included, in slices so the page stays responsive. The result is final, like any other season race. */
  function simulateRound() {
    const rd = seasonRound(), laps = rd.laps ?? rd.layout.laps ?? 4, track = createTrack(rd.layout), entry = rd.field.entry, ais = entry.drivers.map((d) => createAi(d)), r = createRace({ format: { kind: 'sprint', laps, trackId: track.id }, ...entry, seed: rd.seed }, track);
    const me = r.cars.find((c) => c.id === save.career.driver.id); if (me) setRide(me, save.settings.rideHeight);
    const cap = laps * 150 + 150, note = $('s-note');
    openStandings('Simulating the race…'); simming = true; const acts = $('s-actions'); acts.querySelectorAll('button').forEach((b) => { b.disabled = true; }); $<HTMLButtonElement>('stand-x').disabled = true;
    const pump = () => {
      const t0 = performance.now();
      while (r.cars.some((c) => !c.finished) && r.time < cap && performance.now() - t0 < 14) step(r, r.cars.map((c, i) => ais[i](r, c, c.finished ? 'defensive' : rd.field.field[i].approach, STEP)));
      if (r.cars.some((c) => !c.finished) && r.time < cap) { note.textContent = `Simulating: ${Math.round(r.time)} s of race time`; setTimeout(pump, 0); return; }
      const line = rd.season.onRace({ order: [...r.finishOrder], dnf: r.cars.filter((c) => !c.finished).map((c) => c.id), sim: r, ...(me ? { repairs: { cost: me.repairCost + repairPlan(build(), me.dmg).cost + rebuildCost(build(), me.dmg), pits: me.pits }, dmg: me.dmg } : {}) }), pos = r.finishOrder.indexOf(save.career.driver.id) + 1;
      pendingAfter = null; // a simulated weekend has no scene to watch
      simming = false; $<HTMLButtonElement>('stand-x').disabled = false; weekendUi(); renderSeason(); checkFolded(); $('s-note').textContent = `Simulated: the AI drove your car to ${pos ? `${pos}${['st', 'nd', 'rd'][pos - 1] ?? 'th'} place` : 'a non-finish'}. ${line}`;
    };
    pump();
  }

  // ---- test track
  // Testing only: a run with nobody but the rival. It counts as time spent together, so they remember it and may ring.
  let duelOn = false, duels = 0;
  function rivalPair(circuit: string) {
    const w = save.world!, me = save.career.driver.id, lid = playerLeague(w);
    const f = fieldFromWorld(w, lid, (Date.now() & 0x7fffffff) || 1, clone(build()), save.career.adapt?.index ?? 0, 1, [me, w.rivalId!], circuit); // you start just ahead, so they are the one attacking
    const field = f.field.slice(0, 2), ids = field.map((x) => x.driver.id);
    return { field, entry: { ...f.entry, cars: f.entry.cars.slice(0, 2), drivers: f.entry.drivers.slice(0, 2), relations: f.entry.relations!.filter((r) => ids.includes(r.from)) } };
  }
  /** What the rival makes of the run just driven (once, on leaving or restarting it). */
  function afterDuel() {
    const sim = duelOn ? race?.state() : null; if (!sim || sim.time < 20) return; // left straight away: nothing happened
    duelOn = false;
    const w = save.world!, me = save.career.driver.id, rid = w.rivalId!, said = bondOf(w, rid).said, place = (id: string) => sim.finishOrder.indexOf(id) + 1 || null;
    for (const topic of new Set(EXCHANGES.map((e) => e.topic))) { const all = EXCHANGES.filter((e) => e.topic === topic).map((e) => e.id); if (all.every((id) => said.includes(id))) for (const id of all) said.splice(said.indexOf(id), 1); } // testing may hear them again
    afterRace(w, { circuit: (CIRCUITS[testCircuit] ?? KESTREL).name, round: `Test run ${++duels}`, together: { incident: worst(incidents(sim.events, me, rid)), watched: sim.watched, place: place(me), theirPlace: place(rid) } });
    markDirty();
  }
  let lastAi = false, testCircuit = 0, raceWhere: [WhereKind, string, string] = ['race', '', 'Race'];
  let seasonRace = false, starting = 0;
  /** The card before a championship session: the circuit, the championship as it stands, and the points on offer. */
  function drawRaceCard(qual: boolean) {
    const w = save.world!, s = currentSeason(w), c = configOf(w, s), lid = playerLeague(w), lg = leagueOf(c, lid), nr = nextRound(w)!, me = save.career.driver.id;
    $('rc-kind').textContent = `${lg.name}  ·  ${nr.round.name} of ${c.calendar.length}  ·  ${qual ? 'Qualifying' : 'Race'}`;
    $('rc-name').textContent = circuitName(nr.round.circuit);
    const rows = leagueStandings(w, s, lid), mine = rows.findIndex((r) => r.driverId === me), at = rows.map((_, i) => i).slice(0, 8); if (mine >= 8) at[7] = mine;
    const list = (id: string, items: [string, string, string, boolean][]) => { const ol = $(id); ol.textContent = ''; for (const [a, b, p, you] of items) { const li = document.createElement('li'); if (you) li.className = 'me'; for (const t of [a, b, p]) { const x = document.createElement('span'); x.textContent = t; li.append(x); } ol.append(li); } };
    list('rc-standings', at.map((i) => [String(i + 1), i === mine ? 'You' : w.drivers[rows[i].driverId].name, String(rows[i].points), i === mine]));
    list('rc-points', (c.points.find((p) => p.id === lg.points)?.points ?? []).map((p, i) => [ord(i + 1), '', String(p), false]));
    $('rc-note').textContent = qual ? 'Qualifying sets the grid. Points are scored in the race.' : '';
    $('rc-skip').textContent = 'Getting the circuit ready…'; const card = $('racecard'); card.classList.remove('ready', 'plain'); card.hidden = false;
  }
  function go(ai: boolean, round = false, qual = false, practice = false, duel = false) {
    afterDuel(); race?.dispose(); lastAi = ai; duelOn = duel; setPause(false); seasonRace = round; qualiOpen = qual && !practice; $('again').hidden = round; $('leave').textContent = practice ? 'Leave' : qual ? 'Back to the garage' : round ? 'Continue' : 'Leave the track'; $('quit').textContent = qual ? 'Abandon the lap (no time)' : 'Leave the track'; $('results').querySelector('strong')!.textContent = 'Run complete';
    const rd = round ? seasonRound() : null, solo = qual && rd ? (() => { const me = rd.field.field.find((f) => f.name === 'You')!; return { entry: { cars: [me.entry], drivers: [me.driver], relations: [] }, field: [me] }; })() : null;
    $('race').hidden = false; $('racecanvas').append(el);
    raceWhere = [qual ? 'quali' : 'race', (rd ? rd.layout : CIRCUITS[testCircuit] ?? KESTREL).name, practice ? (qual ? 'Practice qualifying' : 'Practice race') : qual ? 'Qualifying' : round ? 'Race' : 'Test run'];
    const intro = !(window as unknown as { __hover?: { noIntro?: boolean } }).__hover?.noIntro, carded = intro && !!rd;
    const pair = duel ? rivalPair((CIRCUITS[testCircuit] ?? KESTREL).id) : null; if (pair) raceWhere[2] = 'Rival only';
    const start = (at?: number) => {
      race = startRace({ ...(pair ? { field: pair, duel: save.world!.rivalId! } : {}), intro, ...(at ? { card: { at } } : {}), onQuality: () => sizeRace(), index: rd ? rd.index : save.career.adapt?.index ?? 0, onResult: ({ bestClean, build, track }) => { if (practice) return; const idx = save.career.adapt?.index ?? 0, next = updateIndex(idx, paceIndex(parLap(track, build), bestClean)); if (next !== idx) { save.career.adapt = { index: next }; markDirty(); } }, layout: rd ? rd.layout : CIRCUITS[testCircuit] ?? KESTREL, ...(rd ? { laps: rd.laps, seed: rd.seed, field: solo ?? rd.field, season: qual || practice ? undefined : rd.season } : {}), ...(qual ? { qualifying: { onLap: (t: number, cost: number, dmg: Damage) => { if (practice) return 'Practice lap: nothing is recorded.'; noteRepair(dmg); return recordQuali(t, cost); } } } : {}), renderer, environment: scene.environment, build: clone(build()), driver: save.career.driver, ride: save.settings.rideHeight, ai, approach: 'balanced', read: input.read });
      (window as unknown as { __hover: { race?: unknown } }).__hover.race = race; sizeRace();
    };
    if (!carded) { $('racecard').hidden = true; start(); return; }
    // the card goes up first and is given two frames to reach the screen, so building the circuit happens behind it
    drawRaceCard(qual); const at = performance.now(), mine = ++starting;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (mine === starting) start(at); }));
  }
  // ---- the opening of a career: who you are and who your rival is, then a race already under way on a country road
  let story: ReturnType<typeof createStory> | null = null;
  const setup = createSetup({ root: $('newcareer'), renderer, environment: scene.environment, el, done: (r) => { keepCast(r); if (r.skip) toHq(); else startStory(); } });
  function keepCast({ player, rival, skip }: SetupResult) {
    const w = save.world!, id = save.career.driver.id;
    save.career.driver.name = player.name; if (w.drivers[id]) w.drivers[id].name = player.name;
    if (w.rivalId && w.drivers[w.rivalId]) w.drivers[w.rivalId].name = rival.name;
    save.look = { ...player.look, wear: DEFAULT_WEAR }; save.story = { step: skip ? 'done' : 'race', suit: player.look.wear, rivalLook: rival.look };
    markDirty(); void doSave();
  }
  function openSetup() { clearScreen(); setup.open(); }
  function startStory(fromCrash = false) {
    clearScreen(); show();
    const w = save.world!, me = save.career.driver, st = save.story;
    const player = { name: me.name, look: { ...readLook(save.look), wear: st?.suit ?? suitNamed('gold') } };
    const rival = { name: (w.rivalId && w.drivers[w.rivalId]?.name) || RIVALS[0].name, look: st?.rivalLook ? readLook(st.rivalLook) : RIVALS[0].look };
    const { field, driver } = storyField(me.id, me.name, rival.name);
    $('race').hidden = false; $('racecanvas').append(el); $('quit').textContent = 'Skip the intro';
    const card = $('racecard'); $('rc-kind').textContent = 'Rural league  \u00B7  last round'; $('rc-name').textContent = 'Wattle Creek Sprint'; $('rc-skip').textContent = 'Getting the road ready\u2026'; card.classList.add('plain'); card.classList.remove('ready'); card.hidden = false;
    const at = performance.now(), mine = ++starting;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (mine !== starting) return;
      story = createStory({ player, rival, owner: OWNER_LOOK, fromCrash, root: $('race'), done: endStory });
      race = startRace({ story, card: { at }, intro: false, layout: BUSH, laps: 1, seed: 20261223, field, renderer, environment: scene.environment, build: clone(field.field[0].entry.build), driver, ride: 'medium', ai: false, approach: 'balanced', read: input.read, onQuality: () => sizeRace() });
      Object.assign((window as unknown as { __hover: object }).__hover, { race, story }); sizeRace();
    }));
  }
  function endStory() {
    starting++; story = null; race?.dispose(); race = null; $('racecard').hidden = true; $('race').hidden = true; setPause(false);
    if (save.story) save.story.step = 'done'; else save.story = { step: 'done' };
    markDirty(); void doSave(); toHq();
  }
  /** wherever this save had got to in the opening */
  const resumeStory = () => { if (save.story?.step === 'setup') openSetup(); else if (save.story?.step === 'race') startStory(); };
  function leave() { const duelled = duelOn; afterDuel(); duelOn = false; if (qualiOpen) { qualiOpen = false; if (race) noteRepair(race.damage()); recordQuali(null, race?.repairCost() ?? 0); } race?.dispose(); race = null; $('race').hidden = true; setPause(false); const was = seasonRace; seasonRace = false; show(); if (was) shop.newVisit((Math.random() * 1e9) | 0, t); modeUi(); if (was && pendingAfter) { const p = pendingAfter; pendingAfter = null; openAfter(p.f, p.dmg); } else { checkFolded(); if (was || duelled) ringAfter(); } }
  function sizeRace() { if (!race) return; const w = $('racecanvas'); renderer.setPixelRatio(renderScale()); renderer.setSize(w.clientWidth, w.clientHeight, false); syncOutline(renderer); }
  new ResizeObserver(sizeRace).observe($('racecanvas'));
  const press = (id: string, f: () => void) => ($(id).onclick = () => { f(); $(id).blur(); });
  press('pitbtn', () => race?.togglePit()); press('again', () => go(lastAi, false, false, duelOn, duelOn)); press('leave', leave); press('quit', () => { if (story) return endStory(); if (race?.playerHome()) { setPause(false); race.closeOut(); } else leave(); });
  press('who-you', () => race?.setAi(false)); press('who-ai', () => race?.setAi(true)); press('mute', () => (race ? race.mute() : setPref('sound', !prefs.sound))); press('view', () => race?.cycleView()); press('anime', () => (race ? race.toggleAnime() : setPref('anime', !prefs.anime))); press('blur', () => (race ? race.toggleBlur() : setPref('blur', !prefs.blur))); press('racepause', () => setPause(true));
  document.querySelectorAll<HTMLButtonElement>('#approaches button').forEach((b) => (b.onclick = () => { race?.setApproach(b.dataset.a as 'balanced'); b.blur(); }));
  const stands = new THREE.Group(); scene.add(stands);
  const steel = toon({ color: '#f0b030', spec: 0.6, size: 0.9 }), grey = toon({ color: '#4a5262', spec: 0.5, size: 0.92 });
  for (const z of [-1.1, 0.9]) {
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; stands.add(o); };
    put(new THREE.BoxGeometry(1.5, 0.1, 0.22), steel, 0, 0.75);
    for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(0.06, 0.09, 0.72, 12), grey, s * 0.58, 0.37); put(new THREE.CylinderGeometry(0.22, 0.25, 0.06, 20), grey, s * 0.58, 0.03); }
  }

  function resize() {
    if (race) return;
    const box = el.parentElement!, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); syncOutline(renderer);
    if (!inspect && d3) dio.frame(camera, w, h, 0);
    else if (!inspect) {
      // Level camera with the principal point moved to the painted horizon, so car and room share one perspective.
      camera.fov = 41.6; camera.aspect = 1600 / 1140; camera.setViewOffset(1600, 1140, 0, 240, 1600, 900);
    } else { const sh = panel ? drawer.offsetWidth / 2 : 0; if (sh) camera.setViewOffset(w, h, sh, 0, w, h); else camera.clearViewOffset(); camera.fov = w / h < 1.2 ? 44 : 32; camera.aspect = w / h; }
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe($('shopcar'));

  // ---- pause, fullscreen, saving
  $('bookbtn').onclick = () => { $('bookbtn').blur(); book.open(); }; $('pausebook').onclick = () => book.open();
  $('resume').onclick = () => setPause(false);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { $('savestate').textContent = 'Fullscreen is not available here'; } };
  // TESTING TOGGLE: the facility level (0 = garage, 1 = + staff wing, 2 = + office wing). It will come from sponsorship and league progress once the finance system exists; until then the player flips it here.
  let facility = 0; try { facility = Math.max(0, Math.min(4, Number(localStorage.getItem('hover.facility')) || 0)); } catch { /* storage may be unavailable */ }
  dio.setLevel(facility);
  const facBtn = $('facility'), facLabel = () => { facBtn.textContent = `Facility (testing): ${['garage only', 'garage + staff wing', 'garage + staff wing + inventory', '+ office (upper left)', 'complete facility (+ R&D lab)'][facility]}`; facBtn.setAttribute('aria-pressed', String(!!facility)); };
  const setFacility = (n: number) => { facility = n; try { localStorage.setItem('hover.facility', String(facility)); } catch { /* optional */ } dio.setLevel(facility); facLabel(); modeUi(); };
  facBtn.onclick = () => { setFacility((facility + 1) % 5); facBtn.blur(); }; facLabel();
  const sceneBtn = $('scene3d'), sceneLabel = () => { sceneBtn.textContent = `Workshop scene: ${d3 ? '3D diorama' : '2D illustration'}`; sceneBtn.setAttribute('aria-pressed', String(d3)); };
  sceneBtn.onclick = () => { d3 = !d3; try { localStorage.setItem('hover.scene', d3 ? '3d' : '2d'); } catch { /* optional */ } if (!d3) { for (const [id, [x, y]] of Object.entries(hot0)) { $(id).style.setProperty('--x', x); $(id).style.setProperty('--y', y); } } sceneLabel(); modeUi(); sceneBtn.blur(); }; sceneLabel();
  $('buildinfo').textContent = `Hover Racing - ${typeof __BUILD__ === 'string' ? __BUILD__ : 'dev'}`;
  const backup = $<HTMLTextAreaElement>('backup'), note = (m: string) => ($('savemsg').textContent = m);
  function newGame() {
    clearScreen(); save = ensureWorld(newSave()); save.story = { step: 'setup' }; pendingRepair = null; unsaid = null; moneyNews = []; bubble.classList.remove('show');
    refresh(); show(); modeUi(); setFocus(null); void doSave(); $('savestate').textContent = 'New game'; openSetup();
  }
  $('gameover-new').onclick = () => { $('gameover').hidden = true; newGame(); };
  /** out of money with no lender left: the career is over. Shown once the player is back from the race. */
  function checkFolded() {
    const on = !!save.econ?.folded && !race && !simming;
    if (on && $('gameover').hidden) { $('gameover-note').textContent = `The money has run out and the lender will not help again. ${save.career.team.name ?? 'The team'} folded in season ${save.world ? currentSeason(save.world).year : 1}.`; fin.close(); spons.close(); }
    $('gameover').hidden = !on;
  }
  async function doSave() { save.savedAt = Date.now(); dirty = false; backup.value = JSON.stringify(save); $('savestate').textContent = 'Saving…'; const m = await write(save); note(m); $('savestate').textContent = m.startsWith('Could not') ? 'Not saved' : 'Saved'; }
  $('savebtn').onclick = doSave;
  $('copy').onclick = async () => { backup.value = JSON.stringify(save); try { await navigator.clipboard.writeText(backup.value); note('Backup copied. Paste it into a text file to keep it.'); } catch { backup.select(); note('Copy is blocked here. The text is selected: press Ctrl+C or Cmd+C.'); } };
  $('restore').onclick = () => { const s = parseSave(backup.value.trim()); if (!s) return note('That text is not a complete save backup. Nothing was changed.'); save = ensureWorld(s); moneyNews = []; phone.forget(); markDirty(); refresh(); note('Backup loaded. Press Save to keep it.'); ringMark(); };
  // reloading is allowed: back to the last save, after a second click to be sure
  let sure = 0;
  $('loadlast').onclick = async () => {
    if (Date.now() - sure > 6000) { sure = Date.now(); return note('Anything since your last save will be lost. Press again to load it.'); }
    sure = 0; const a = readLocal(), b = await readCloud(), s = a && b ? (a.savedAt >= b.savedAt ? a : b) : a ?? b;
    if (!s) return note('There is no save to load yet.');
    clearScreen(); save = ensureWorld(s); moneyNews = []; dirty = false; phone.forget(); moneyTick(); refresh(); toHq(); ringMark(); backup.value = JSON.stringify(save); $('savestate').textContent = 'Save loaded'; note('Your last save is loaded.');
  };

  $('loading').hidden = true; show(); modeUi(); moneyTick(); refresh(); backup.value = JSON.stringify(save); checkFolded(); ringMark();
  if (!ensureEcon(save).contracts.length && !moneyNews.length) say({ text: 'We have no sponsors signed. The Sponsors button by the cash shows who is offering.', mood: 'focused', gesture: 'nod' }, { look: 'viewer' });
  $('savestate').textContent = save.savedAt ? 'Save loaded' : 'New game';
  // somebody with nothing kept here waits a moment, covered, while their account is checked
  if (!localAtStart) { const p = document.createElement('p'); p.className = 'nc-wait'; p.textContent = 'Loading your career\u2026'; $('newcareer').replaceChildren(p); $('newcareer').hidden = false; } else resumeStory();
  readCloud().then((s) => {
    const waiting = !localAtStart && !setup.active() && !race && !$('newcareer').hidden;
    if (s && (waiting || (s.savedAt > save.savedAt && !dirty))) { save = ensureWorld(s); moneyNews = []; moneyTick(); refresh(); $('savestate').textContent = 'Save loaded'; backup.value = JSON.stringify(s); }
    if (!waiting) return;
    $('newcareer').hidden = true;
    if (!s) { save.story = { step: 'setup' }; openSetup(); } else resumeStory();
  });

  // frame-rate readout (switched in the debug panel): fps, frame time, draw calls and triangles of the last drawn frame
  let wkFps = fpsPref(), fpsN = 0, fpsT = 0;
  const wkLine = $('wkfpsline'), wkShow = () => { $('fps').setAttribute('aria-pressed', String(wkFps)); wkLine.hidden = !wkFps || !!race; };
  press('fps', () => { if (race) race.toggleFps(); else { wkFps = !wkFps; setFpsPref(wkFps); fpsN = 0; fpsT = 0; wkShow(); } }); wkShow();

  // ---- debug panel: testing tools, on every screen. Nothing here is part of the game.
  paintPrefs();
  const dbg = $('debug'), dbgTab = $('dbg-tab'), dbgNote = (m: string) => ($('dbg-note').textContent = m);
  const dbgOpen = (on: boolean) => { dbg.classList.toggle('open', on); dbg.toggleAttribute('inert', !on); dbgTab.setAttribute('aria-expanded', String(on)); if (!on) dbgNote(''); };
  press('dbg-tab', () => dbgOpen(!dbg.classList.contains('open'))); press('dbg-x', () => dbgOpen(false));
  addEventListener('keydown', (e) => { if (e.code === 'Backquote' && !e.repeat && !(e.target as HTMLElement).closest('textarea, input, select')) dbgOpen(!dbg.classList.contains('open')); });
  /** leaves whatever is on screen without recording anything, so a jump from the panel never costs a result */
  function clearScreen() {
    starting++; closeAfter(true); $('racecard').hidden = true; qualiOpen = false; story = null; setup.close(); $('newcareer').hidden = true;
    if (race) { race.dispose(); race = null; $('race').hidden = true; seasonRace = false; }
    setPause(false); closeStandings(true); fin.close(); spons.close(); phone.close(); if (homeOn) setHome(false);
    openPanel(null); confP = 0; awayAtHq = false;
  }
  const toHq = () => { clearScreen(); awayAtHq = atWeekend(); show(); modeUi(); setFocus(null); };
  const toRoom = (room: RoomId) => { const need = { garage: 0, staff: 1, inventory: 2, office: 3, lab: 4 }[room]; toHq(); if (facility < need) setFacility(need); setFocus(room); };
  /** the garage in whichever place the season has the team (HQ or trackside) */
  const toGarage = () => { clearScreen(); show(); modeUi(); if (!atEvent()) setFocus('garage'); };
  /** the post-race scene with made-up results, so it can be looked at without racing; nothing is recorded */
  let samples = 0;
  function sampleAfter(place: number) {
    const w = save.world!, me = save.career.driver.id, rid = w.rivalId || 'rival', rivalName = w.drivers[rid]?.name ?? RIVALS[0].name, others = Object.values(w.drivers).filter((d) => d.id !== me && d.id !== rid).slice(0, 3);
    const top = [others[0], others[1], others[2]].map((d, i) => ({ id: d?.id ?? `x${i}`, name: d?.name ?? 'Driver', you: false, rival: false }));
    if (place <= 3) top[place - 1] = { id: me, name: 'You', you: true, rival: false }; top[place === 1 ? 1 : 0] = { id: rid, name: rivalName, you: false, rival: true };
    openAfter({ place, start: 9, of: 16, round: 'Sample round', circuit: 'Debug circuit', seed: samples++, top, rival: { name: rivalName, place: place === 1 ? 2 : 1, gap: 0.8, clashed: place > 3 },
      damage: place > 3 ? ['Front wing damaged', '1 emitter weak'] : [], repairs: place > 3 ? 18000 : 0, pits: 0, money: [{ label: 'Prize money', amount: 40000 }], total: 40000, notes: [], champ: { pos: 4, of: 16, points: 31, gained: 12 }, seasonOver: false },
      place > 3 ? { em: [1, 0.6, 1, 1, 1, 1, 1, 1], aero: { frontWing: 0.4 }, ctl: 1 } : null);
  }
  /** travels to the next round if the team is at HQ (this is a real step in the season) */
  function toTrack(): boolean {
    toGarage();
    if (!nextRound(save.world!)) { openStandings('The season is over: there is no next round.'); return false; }
    if (!atEvent()) { save.world = advance(save.world!, { type: 'travelToNext' }).world; markDirty(); weekendUi(); }
    return true;
  }
  const practice = (qual: boolean) => { clearScreen(); if (!nextRound(save.world!)) { dbgNote('The season is over: there is no next round.'); return; } show(); go(false, true, qual, true); };
  const testRun = (circuit: number, ai = false) => { clearScreen(); show(); modeUi(); testCircuit = circuit; go(ai); };
  const rivalRun = (circuit: number) => {
    const w = save.world!; if (!w.rivalId || !currentSeason(w).grids[playerLeague(w)].includes(w.rivalId)) { dbgNote('Your rival is not in your league just now.'); return; }
    clearScreen(); show(); modeUi(); testCircuit = circuit; go(false, false, false, true, true);
  };
  const CALLS: [string, Parameters<typeof cheats.rivalCall>[1]][] = [['You hit them', 'blame'], ['Nobody sure', 'unsure'], ['They hit you', 'sorry'], ['Clean fight', 'clean'], ['They beat you', 'gloat'], ['You beat them', 'sore'], ['Quiet week', 'quiet']];
  const PLACES: [string, [string, () => void][]][] = [
    ['HQ', [['Whole HQ', toHq], ['Garage', () => toRoom('garage')], ['Staff room', () => toRoom('staff')], ['Inventory', () => toRoom('inventory')], ['Office', () => toRoom('office')], ['R&D lab', () => toRoom('lab')], ['Home', () => { toHq(); setHome(true); }]]],
    ['Garage screens', [['Configure car', () => { toGarage(); openPanel('configure'); }], ['Standings', () => { toGarage(); openStandings(); }]]],
    ['Race weekend', [['Trackside garage', () => toTrack()], ['Practice qualifying', () => practice(true)], ['Practice race', () => practice(false)], ['After a race: podium', () => sampleAfter(2)], ['After a race: garage', () => sampleAfter(7)]]],
    ['Test runs', [['Drive: Kestrel Ridge', () => testRun(0)], ['Drive: Proving Loop', () => testRun(1)], ['AI drives: Kestrel', () => testRun(0, true)], ['AI drives: Proving', () => testRun(1, true)], ['Rival only: Proving Loop', () => rivalRun(1)], ['Rival only: Kestrel', () => rivalRun(0)]]],
    ['The opening', [['Create driver and rival', openSetup], ['Opening race', () => startStory()], ['Crash cut-scene', () => startStory(true)]]],
    ['Rival calls', CALLS.map(([label, topic]): [string, () => void] => [label, () => { if (!save.world) return; toHq(); const said = cheats.rivalCall(save, topic); markDirty(); ringMark(); if (!phone.waiting()) { dbgOpen(true); dbgNote(said); } else dbgOpen(false); }]).concat([['Several calls at once', () => { if (!save.world) return; toHq(); cheats.rivalCall(save, 'blame'); phone.testCalls(); markDirty(); ringMark(); dbgOpen(false); }]])],
    ['New character trial', [['Look at him', () => { toHq(); dbgOpen(false); trial.open(); }], ['Phone call with him', () => { toHq(); dbgOpen(false); phone.trialCall(); }]]],
    ['Other', [['Handbook', () => { dbgOpen(false); book.open(); }]]],
  ];
  // things that take many races to reach (testing only): each runs the real rules, then the panel stays open to say what happened
  const skipped = (n: number) => `Skipped ${n} race${n === 1 ? '' : 's'}.${!save.world || nextRound(save.world) ? '' : ' The season is over: open Standings for the promotion sprints.'}`;
  const SHORTCUTS: [string, [string, () => string][]][] = [
    ['Skip ahead', [['1 race, mid-field', () => skipped(Number(cheats.skipRace(save, 10)))], ['To next bill, mid-field', () => skipped(cheats.skipTerm(save, 10))], ['Season, mid-field', () => skipped(cheats.skipSeason(save, 10))], ['Season, winning', () => skipped(cheats.skipSeason(save, 1))], ['Season, at the back', () => skipped(cheats.skipSeason(save, 19))]]],
    ['Sponsors and people', [['Reach Partner', () => cheats.toPartner(save)], ['Offer extensions', () => cheats.offerExtensions(save)], ['Known as clean', () => cheats.setImage(save, 0.9)], ['Known as rough', () => cheats.setImage(save, -0.9)], ['Start a feud', () => cheats.startFeud(save)]]],
    ['Money trouble', [['Go broke', () => cheats.goBroke(save)]]],
    ['Damage cover', [['Cover every race', () => cheats.signCover(save, 'cover')], ['Season pool', () => cheats.signCover(save, 'pool')], ['Bad crash bill', () => cheats.crashBill(save)]]],
    ['Rival feelings', [['Make them bitter', () => cheats.rivalFeels(save, 'bitter')], ['Make them warm', () => cheats.rivalFeels(save, 'warm')], ['Start afresh', () => cheats.rivalFeels(save, 'fresh')], ['New week (can call again)', () => cheats.rivalFeels(save, 'week')]]],
    ['Rival pace', [['New driver', () => cheats.setPace(save, 0)], ['Quick driver', () => cheats.setPace(save, 0.08)], ['Very quick', () => cheats.setPace(save, 0.16)], ['Flat out', () => cheats.setPace(save, ADAPT.cap)]]],
  ];
  for (const [title, list] of SHORTCUTS) {
    const h = document.createElement('h4'), grid = document.createElement('div'); h.textContent = title; grid.className = 'dbg-grid';
    for (const [label, act] of list) {
      const b = document.createElement('button'); b.textContent = label;
      b.onclick = () => {
        b.blur(); if (simming) return dbgNote('A simulation is running. Wait for it to finish.');
        if (!save.world) return dbgNote('Start a career first.');
        clearScreen(); toHq(); const said = act(); markDirty(); weekendUi(); refresh(); updateApprove(); checkFolded(); dbgNote(said);
      };
      grid.append(b);
    }
    $('dbg-go').append(h, grid);
  }
  for (const [title, list] of PLACES) {
    const h = document.createElement('h4'), grid = document.createElement('div'); h.textContent = title; grid.className = 'dbg-grid';
    for (const [label, jump] of list) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { b.blur(); if (simming) return dbgNote('A simulation is running. Wait for it to finish.'); dbgOpen(false); jump(); }; grid.append(b); }
    $('dbg-go').append(h, grid);
  }
  function simulate(whole: boolean) {
    if (simming) return dbgNote('A simulation is already running.');
    if (!partsReady()) return dbgNote('The car has parts that are not bought yet. Buy them first.');
    dbgOpen(false); if (!toTrack()) return;
    if (whole) simulateWeekend(); else startSession('sim');
  }
  press('wk-sim', () => simulate(false)); press('wk-all', () => simulate(true));
  let resetArm = 0; const resetBtn = $('dbg-reset'), resetIdle = () => { resetArm = 0; resetBtn.textContent = 'Reset game session'; resetBtn.classList.remove('armed'); };
  resetBtn.onclick = () => {
    resetBtn.blur(); if (simming) return dbgNote('A simulation is running. Wait for it to finish.');
    if (!resetArm) { resetArm = window.setTimeout(resetIdle, 5000); resetBtn.textContent = 'Really? This wipes your save. Click again'; resetBtn.classList.add('armed'); return; }
    clearTimeout(resetArm); resetIdle(); dbgOpen(false); $('gameover').hidden = true; newGame();
  };

  // ---- the configure view: a veil that rubs the room out to the page's backdrop, and a camera that closes on the car
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); veil.frustumCulled = false;
  const veilScene = new THREE.Scene(), veilCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); veilScene.add(veil);
  const bay = createBay(build().number); scene.add(bay.group);
  const orbit = new THREE.PerspectiveCamera(), tgt = new THREE.Vector3(), roomPos = new THREE.Vector3(), roomQuat = new THREE.Quaternion();
  const smooth = (x: number) => x * x * (3 - 2 * x);
  /** the camera between the garage's fixed view (confP 0) and the free orbit round the car (confP 1) */
  function placeCamera(cw: number, ch: number) {
    const e = smooth(confP), sh = sideK * drawer.offsetWidth / 2, c = car!.group.position;
    tgt.set(c.x, c.y + 0.75, c.z);
    orbit.position.set(tgt.x + Math.sin(yaw) * Math.cos(pitch) * dist, tgt.y + Math.sin(pitch) * dist, tgt.z + Math.cos(yaw) * Math.cos(pitch) * dist); orbit.lookAt(tgt);
    dio.frame(camera, cw, ch, sh);
    if (e <= 0) return;
    const near = camera.near, far = camera.far, fov = camera.fov; roomPos.copy(camera.position); roomQuat.copy(camera.quaternion);
    camera.position.lerpVectors(roomPos, orbit.position, e); camera.quaternion.slerpQuaternions(roomQuat, orbit.quaternion, e);
    camera.fov = fov + ((cw / ch < 1.2 ? 44 : 32) - fov) * e; camera.near = near + (0.1 - near) * e; camera.far = Math.max(far, 100);
    if (sh) camera.setViewOffset(cw, ch, sh, 0, cw, ch); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }
  function drawGarage() {
    const e = smooth(confP), shade = stage.catcher.material as THREE.ShadowMaterial;
    stage.bayLight(d3 ? e : 0); bay.place(car!.group, camera);
    if (!d3 || confP <= 0 || confP >= 1) { const inBay = d3 && confP >= 1; if (d3) dio.show(confP < 1 && !homeOn); bay.group.visible = inBay; stage.catcher.visible = !d3; shade.opacity = 0.4; renderer.render(scene, camera); return; }
    // through the dark: first the room (with the car's cradles) is rubbed out behind the car, then the workshop comes up round it
    const first = e < 0.5, cover = first ? e * 2 : 2 - e * 2;
    dio.show(first); stands.visible = first; bay.group.visible = !first; stage.catcher.visible = false; car!.group.visible = !first; renderer.render(scene, camera);
    renderer.autoClear = false; (veil.material as THREE.MeshBasicMaterial).opacity = cover; renderer.render(veilScene, veilCam); renderer.clearDepth();
    dio.show(false); stands.visible = false; bay.group.visible = false; car!.group.visible = true; stage.catcher.visible = first; shade.opacity = 0.4 * cover; renderer.render(scene, camera);
    renderer.autoClear = true; dio.show(true); stands.visible = !inspect;
  }
  // ---- where you are: worked out from the game's own state every frame, so no screen change can leave it stale
  let whereKey = '';
  function whereNow(): [WhereKind, string, string] {
    if (!$('race').hidden) return raceWhere;
    if (after) return ['trackside', after.f.circuit, after.podium ? 'Podium' : 'Trackside garage'];
    const w = save.world!, team = w.teams[w.drivers[save.career.driver.id]?.teamId ?? '']?.name ?? 'Your team', nr = nextRound(w), away = nr ? circuitName(nr.round.circuit) : team;
    if (homeOn) return creator.active() ? ['person', 'Home', 'Your character'] : decor.active() ? ['home', home.plan.name, 'Decorating'] : ['home', home.plan.name, 'Home'];
    if (inspect) return ['setup', atEvent() ? away : 'Headquarters', panel === 'report' ? 'Build report' : 'Car setup'];
    if (atEvent()) return ['trackside', away, 'Trackside garage'];
    const room = d3 && roomNow ? dio.rooms().find((r) => r.id === roomNow) : null;
    return room ? [room.id as WhereKind, 'Headquarters', room.name] : ['hq', team, 'Headquarters'];
  }
  function drawWhere() {
    const [kind, over, name] = whereNow(), key = `${kind}|${over}|${name}`; if (key === whereKey) return; whereKey = key;
    for (const id of ['where-top', 'where-race']) { const e = $(id); e.style.setProperty('--wc', WHERE_COLOUR[kind]); e.querySelector('i')!.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${WHERE_ICON[kind]}</svg>`; e.querySelector('small')!.textContent = over; e.querySelector('strong')!.textContent = name; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); }
  }
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    drawWhere();
    if (setup.active()) { setup.frame(dt); return; }
    outlineUniforms.uThin.value = race ? 0 : 1;
    if (race) { wasInGarage = false; wkLine.hidden = true; if (car) car.group.visible = true; race.frame(dt, paused); race.render(); return; }
    if (wkFps !== fpsPref()) { wkFps = fpsPref(); wkShow(); } // switched in a race
    if (wkFps) { fpsN++; fpsT += raw; if (fpsT > 0.5) { const i = renderer.info.render; wkLine.hidden = false; wkLine.textContent = `${Math.round(fpsN / fpsT)} fps  ·  ${((fpsT / fpsN) * 1000).toFixed(1)} ms  ·  ${i.calls} draws  ·  ${Math.round(i.triangles / 1000)}k tris`; fpsN = 0; fpsT = 0; } }
    if (homeOn && !paused) {
      const k = (c: string) => (homeKeys.has(c) ? 1 : 0), cw = el.clientWidth, ch = el.clientHeight;
      { const pr = home.prompt(), key = pr ? pr.label : ''; if (key !== homePrompt) { homePrompt = key; const el2 = $('homeprompt'); el2.hidden = !pr; el2.innerHTML = pr ? `<kbd>E</kbd> ${pr.label}` : ''; el2.classList.toggle('leave', !!pr?.leave); } }
      home.update(dt, k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), !!(k('ShiftLeft') || k('ShiftRight'))); if (cw && ch) home.frame(camera, cw, ch, decor.width() || creator.width());
      wasInGarage = false; stage.key.intensity = LIGHT.keyPower * 0.95; stage.bayLight(0); bay.group.visible = false; renderer.render(scene, camera); return;
    }
    if (paused || !car) { if (paused) renderer.render(scene, camera); return; }
    t += dt; if (spin && inspect) yaw += dt * 0.22;
    if (after?.podium) {
      const cw = el.clientWidth, ch = el.clientHeight; wasInGarage = false; if (!cw || !ch) return;
      dio.show(false); bay.group.visible = false; stands.visible = false; stage.catcher.visible = false; car.group.visible = false; stage.bayLight(0); stage.key.intensity = LIGHT.keyPower;
      const clap = cheers[0]; // once through, swelling in and dying away
      if (clap && clap.duration > 0) clap.volume = 0.5 * Math.max(0, Math.min(1, clap.currentTime / 0.3, (clap.duration - clap.currentTime) / 2.5)) ** 1.5;
      after.podium.update(t, dt, rm.matches); after.podium.frame(camera, cw, ch, panelAfter.width() / 2, rm.matches ? 0 : t); renderer.render(scene, camera); panelAfter.update(dt, speakerAt); return;
    }
    const step01 = rm.matches || !d3 ? 1 : dt / 0.8;
    confP = Math.max(0, Math.min(1, confP + (inspect ? step01 : -step01))); sideK += ((panel ? 1 : 0) - sideK) * Math.min(1, dt * 6);
    car.update(t, dt, drive()); stage.key.intensity = LIGHT.keyPower * (inspect ? 1 : (0.95 + (((window as unknown as { __hover: { sunLock?: number } }).__hover.sunLock ?? shop.sun(t)) - 0.95) * (d3 ? 0.3 : 1)) / 0.95); if (confP < 1) shop.update(t);
    const cw = el.clientWidth, ch = el.clientHeight;
    if (d3) {
      car.group.position.copy(DIO.car); car.group.rotation.y = carYaw + DIO.az; dio.setCar(car.group);
      if (cw && ch) placeCamera(cw, ch); dio.setViewer(camera.position);
      if (after && cw && ch) camera.setViewOffset(cw, ch, panelAfter.width() / 2, 0, cw, ch); // keep the company clear of the card
    } else if (inspect) { car.group.position.set(0, 0, 0); car.group.rotation.y = 0; camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, 0.75 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(0, 0.75, 0); }
    else { camera.position.set(0, 2.05, 9.4); camera.rotation.set(0, 0, 0); car.group.position.set(-1.15, 0, 0); car.group.rotation.y = carYaw; }
    if (bubble.classList.contains('show')) placeBubble();
    // walking into the garage: she may say hello, then mutters now and then; walking out ends whatever she was saying
    const here = inGarage();
    if (here && !wasInGarage) { greetAt = t + 0.9; nextMutter = t + 30 + Math.random() * 30; } else if (!here) { greetAt = 0; bubble.classList.remove('show'); }
    wasInGarage = here;
    if (greetAt && t >= greetAt && !inspect && standWin.hidden) { greetAt = 0; if (!pendingRepair && !unsaid && !bubble.classList.contains('show') && Math.random() < 0.7) say(chatter.greet(), { look: 'viewer' }); }
    if (t > nextMutter) { nextMutter = t + 40 + Math.random() * 55; if (here && !bubble.classList.contains('show') && !inspect && standWin.hidden) say(chatter.mutter(shop.hasCat())); }
    // what she has been waiting to say: first the repairs (once the player is in the garage and nothing is over it), then anything from the configure view
    const listening = here && !inspect && confP <= 0 && standWin.hidden && !fin.isOpen();
    seenFor = listening ? seenFor + dt : 0;
    if (pendingRepair && seenFor > 0.7 && !bubble.classList.contains('show')) { say(chatter.repaired(pendingRepair), { look: 'car' }); pendingRepair = null; unsaid = null; }
    else if (unsaid && here && !inspect && confP <= 0) { const [l, o] = unsaid; unsaid = null; say(l, o); }
    if (!inspect && d3) {
      if (!roomNow) for (const r of dio.rooms()) { const c = chipEls.get(r.id); if (c) { const q = dio.project(camera, r.anchor); c.style.setProperty('--x', q.x.toFixed(2)); c.style.setProperty('--y', q.y.toFixed(2)); c.classList.toggle('hov', roomHover === r.id); } }
      const A = dio.anchors(); for (const [id, k] of [['hot-track', 'track'], ['hot-standings', 'standings'], ['hot-configure', 'configure'], ['hot-report', 'report'], ['hot-store', 'store'], ['hot-fin', 'fin']] as const) { const q = dio.project(camera, A[k]), h = $(id); h.style.setProperty('--x', q.x.toFixed(2)); h.style.setProperty('--y', q.y.toFixed(2)); }
    }
    stands.position.copy(car.group.position); stands.rotation.y = car.group.rotation.y;
    stepStandings(dt);
    drawGarage();
    if (after) panelAfter.update(dt, speakerAt);
  });
}
start().catch((e) => { const l = $('loading'); l.hidden = false; l.textContent = 'The 3D view could not start. Check that hardware acceleration is on in your browser, then reload.'; console.error(e); });
