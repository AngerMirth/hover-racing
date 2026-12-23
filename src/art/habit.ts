import { OUTFITS_PRESET } from './wardrobe.ts';
import * as THREE from 'three';
import { STAND_HIP, type ArmKind, type Frame, type Mechanic } from './figure.ts';
import { blink, idleGesture } from './life.ts';
import { advancePhase } from './gait.ts';
import { ACTS, nearest, type Spot } from '../home/interact.ts';

/**
 * The avatar living in the home: walking up to a piece of furniture, doing the thing (sitting, lying down, washing, watching TV...) and getting up again.
 * Each activity is a short state machine: approach (walk to the spot in front of it), settle (glide onto it with the pose blending in), doing, rise (blend out and step back).
 * Spots come from src/home/interact.ts; the avatar is posed through the Frame fields in src/art/figure.ts; this file owns the timing, the props that react (fridge doors, TV screens)
 * and the little particle effects (water, steam, music, sleep). Nothing here is saved.
 */
export interface Me { x: number; z: number; yaw: number; vx: number; vz: number; phase: number; speed: number; t: number }
export interface Anim { doors: { pivot: THREE.Group; dir: number }[]; screens: THREE.MeshBasicMaterial[] }
export interface Prompt { label: string; leave: boolean }

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
const turn = (a: number, b: number, k: number) => { let d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; };
const WALK_TO = 1.4;
/** jacket and trousers for the wardrobe */
export const OUTFITS: [string, string][] = [['#3f6f9a', '#2b3d58'], ['#a8454f', '#4a2530'], ['#4a8a5a', '#2b4a38'], ['#d8a53a', '#5a4a2a'], ['#7a58ad', '#33284f'], ['#2a2d38', '#15171f'], ['#e8e4dc', '#8a8678']];
const TV_COLOURS = ['#ff8fb1', '#8fd6ff', '#ffe08f', '#a8ff9f', '#c9a8ff', '#ffa86b'];
const GESTURY = new Set(['sit', 'lounge', 'mirror', 'look', 'tv', 'soak', 'warm']);

type Kind = 'drop' | 'steam' | 'note' | 'zzz' | 'spark';
interface Bit { s: THREE.Sprite; life: number; max: number; v: THREE.Vector3; grow: number; size: number; kind: Kind; sway: number }

export function createActivity(o: { fig: Mechanic; me: Me; parent: THREE.Object3D; spots: () => Spot[]; anims: () => Map<number, Anim>; clearSpot: (x: number, z: number) => { x: number; z: number } }) {
  const { fig, me } = o;
  type Phase = 'free' | 'approach' | 'settle' | 'doing' | 'rise';
  const st = { phase: 'free' as Phase, spot: null as Spot | null, t: 0, from: { x: 0, z: 0, yaw: 0 }, exit: { x: 0, z: 0 }, outfit: 0, swapped: false, cand: null as Spot | null, gest: 0, emit: new Map<string, number>() };
  const doors = new Map<THREE.Group, number>();   // how far open each door is, 0..1
  let tvIndex = -1, b = 0;                         // b: how far into the pose (0 standing, 1 fully in it)
  let sleeping = 0;

  // ---- particles: a small pool of sprites
  const bits: Bit[] = [], group = new THREE.Group(); o.parent.add(group);
  const tex: Partial<Record<string, THREE.Texture>> = {};
  const texture = (k: 'dot' | 'z' | 'note') => {
    if (tex[k]) return tex[k]!;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    if (k === 'dot') { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
    else { g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#1a1a2a'; g.fillStyle = k === 'z' ? '#e8f0ff' : '#ffe27a'; const s = k === 'z' ? 'Z' : '\u266A'; g.strokeText(s, 32, 34); g.fillText(s, 32, 34); }
    return (tex[k] = new THREE.CanvasTexture(c));
  };
  const spawn = (kind: Kind, at: THREE.Vector3, v: THREE.Vector3, life: number, size: number, grow = 0) => {
    let bit = bits.find((q) => q.life <= 0);
    if (!bit) {
      if (bits.length >= 90) return;
      const m = new THREE.SpriteMaterial({ map: texture('dot'), transparent: true, depthWrite: false, toneMapped: false }), s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 8; group.add(s);
      bit = { s, life: 0, max: 1, v: v3(), grow: 0, size: 1, kind, sway: 0 }; bits.push(bit);
    }
    const m = bit.s.material as THREE.SpriteMaterial;
    m.map = texture(kind === 'zzz' ? 'z' : kind === 'note' ? 'note' : 'dot'); m.color.set(kind === 'drop' ? '#9fd6ff' : kind === 'steam' ? '#ffffff' : kind === 'spark' ? '#fff0a0' : '#ffffff'); m.needsUpdate = true;
    Object.assign(bit, { life: life, max: life, grow, size, kind, sway: Math.random() * 6 }); bit.v.copy(v); bit.s.position.copy(at); bit.s.scale.setScalar(size); bit.s.visible = true;
  };
  const every = (key: string, rate: number, dt: number, fn: () => void) => { let a = (st.emit.get(key) ?? 0) + dt * rate; while (a >= 1) { a -= 1; fn(); } st.emit.set(key, a); };
  const stepBits = (dt: number) => {
    for (const q of bits) {
      if (q.life <= 0) continue; q.life -= dt; const u = 1 - Math.max(0, q.life) / q.max;
      if (q.life <= 0) { q.s.visible = false; continue; }
      q.s.position.addScaledVector(q.v, dt); if (q.kind === 'note' || q.kind === 'zzz') q.s.position.x += Math.sin(me.t * 3 + q.sway) * 0.1 * dt;
      q.s.scale.setScalar(q.size + q.grow * u); (q.s.material as THREE.SpriteMaterial).opacity = (q.kind === 'steam' ? 0.34 : q.kind === 'drop' ? 0.85 : 1) * Math.min(1, (1 - u) * 3, u * 12 + 0.2);
    }
  };
  const rnd = (a: number) => (Math.random() - 0.5) * 2 * a;

  // ---- what is available
  let list: Spot[] = [];
  const refresh = () => { list = o.spots(); };
  const tvOf = (s: Spot) => (s.model === 'tv' ? s.item.index : s.tv ?? -1);
  const lookOf = (s: Spot): THREE.Vector3 | null => {
    if (s.desk && s.deskAt) return v3(s.deskAt.x, 0.95, s.deskAt.z);
    if (s.tv !== undefined) { const t = list.find((q) => q.act === 'tv' && q.item.index === s.tv); if (t?.look) return v3(t.look.x, t.look.y, t.look.z); }
    return s.look ? v3(s.look.x, s.look.y, s.look.z) : null;
  };
  const armsOf = (s: Spot): [ArmKind, ArmKind] => (s.desk ? ['type', 'type'] : ((s.arms ?? ACTS[s.act].arms) as [ArmKind, ArmKind]));

  const begin = (s: Spot) => { st.spot = s; st.phase = 'approach'; st.t = 0; st.swapped = false; b = 0; tvIndex = -1; sleeping = 0; };
  const finish = () => { fig.undress?.(false); st.phase = 'free'; st.spot = null; b = 0; tvIndex = -1; sleeping = 0; fig.group.rotation.set(0, me.yaw, 0, 'YXZ'); fig.group.position.y = 0; };
  const rise = () => {
    const s = st.spot!, e = o.clearSpot(s.stand.x, s.stand.z); st.exit = e; st.from = { x: me.x, z: me.z, yaw: me.yaw }; st.phase = 'rise'; st.t = 0;
    if (ACTS[s.act].pose === 'stand' && Math.hypot(me.x - e.x, me.z - e.z) < 0.05) finish();
  };

  const api = {
    get busy() { return st.phase !== 'free'; },
    /** for tests: where the activity is */
    state: () => ({ phase: st.phase, t: st.t, act: st.spot?.act ?? null }),
    /** what the prompt on the screen should say right now, or null */
    prompt(): Prompt | null {
      if (st.phase === 'free') return st.cand ? { label: st.cand.label, leave: false } : null;
      if (st.phase === 'doing' && ACTS[st.spot!.act].loop) return { label: ACTS[st.spot!.act].pose === 'lie' ? 'Get up' : ACTS[st.spot!.act].pose === 'stand' ? 'Step away' : 'Stand up', leave: true };
      return null;
    },
    /** the E key: start the nearest activity, or end the current one */
    interact() {
      if (st.phase === 'free') { refresh(); const s = nearest(list, me.x, me.z); if (s) begin(s); return !!s; }
      if (st.phase === 'doing' && ACTS[st.spot!.act].loop) { rise(); return true; }
      return false;
    },
    /** the room was rebuilt or left: drop everything */
    reset() { refresh(); finish(); st.cand = null; for (const q of bits) { q.life = 0; q.s.visible = false; } doors.clear(); },
    /** the list of spots changes with the layout */
    refresh,
    /** advance; returns true when it posed the avatar (otherwise the room walks and poses it) */
    update(dt: number, ix: number, iz: number): boolean {
      stepBits(dt);
      // props follow the activity
      const s = st.spot, on = !!s && (st.phase === 'doing' || (st.phase === 'settle' && b > 0.6));
      tvIndex = on && s ? tvOf(s) : -1;
      const fr = on && s && s.act === 'fridge' ? s.item.index : -1;
      let open = 0; if (fr >= 0) { const t = st.t; open = t < 0.8 ? ease(t / 0.8) : t < 2.2 ? 1 : t < 3 ? 1 - ease((t - 2.2) / 0.8) : 0; }
      for (const [i, a] of o.anims()) {
        for (const sm of a.screens) sm.color.set(i === tvIndex ? TV_COLOURS[Math.floor(me.t / 2.4) % TV_COLOURS.length] : '#14161e');
        for (const d of a.doors) { const cur = doors.get(d.pivot) ?? 0, want = i === fr ? open : 0, nx = cur + (want - cur) * Math.min(1, dt * 9); doors.set(d.pivot, nx); d.pivot.rotation.y = d.dir * 1.9 * nx; }
      }
      if (st.phase === 'free') {
        refresh(); st.cand = nearest(list, me.x, me.z);
        return false;
      }
      const sp = st.spot!, spec = ACTS[sp.act], pose = spec.pose;
      st.t += dt; st.cand = null;
      const moving = Math.hypot(ix, iz) > 0.2;
      let speed = 0, lift = 0, yawOff = 0;
      if (st.phase === 'approach') {
        if (moving) { finish(); return false; }
        const dx = sp.stand.x - me.x, dz = sp.stand.z - me.z, dist = Math.hypot(dx, dz), step = Math.min(dist, WALK_TO * dt);
        if (dist < 0.04) { st.phase = 'settle'; st.t = 0; st.from = { x: me.x, z: me.z, yaw: me.yaw }; }
        else { me.x += (dx / dist) * step; me.z += (dz / dist) * step; me.yaw = turn(me.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10)); speed = WALK_TO; me.phase = advancePhase(me.phase, step, WALK_TO); }
      } else if (st.phase === 'settle') {
        const far = Math.hypot(sp.x - sp.stand.x, sp.z - sp.stand.z) > 0.1, dur = far ? 0.95 : 0.4, u = ease(st.t / dur);
        me.x = st.from.x + (sp.x - st.from.x) * u; me.z = st.from.z + (sp.z - st.from.z) * u; me.yaw = turn(st.from.yaw, sp.yaw, u); b = pose === 'stand' ? 0 : u; lift = far ? Math.sin(Math.PI * u) * 0.12 : 0;
        if (st.t >= dur) { st.phase = 'doing'; st.t = 0; b = pose === 'stand' ? 0 : 1; }
      } else if (st.phase === 'doing') {
        me.x = sp.x; me.z = sp.z; me.yaw = sp.yaw; b = pose === 'stand' ? 0 : 1;
        if (moving || (!spec.loop && st.t > spec.secs)) rise();
      } else {   // rise
        const u = ease(st.t / 0.8); me.x = st.from.x + (st.exit.x - st.from.x) * u; me.z = st.from.z + (st.exit.z - st.from.z) * u; me.yaw = st.from.yaw;
        b = pose === 'stand' ? 0 : 1 - u; lift = Math.hypot(st.exit.x - st.from.x, st.exit.z - st.from.z) > 0.1 ? Math.sin(Math.PI * u) * 0.12 : 0;
        if (u >= 1) { finish(); return false; }
      }
      me.vx = me.vz = 0; me.speed = speed;
      const doing = st.phase === 'doing', armsOn = doing || (st.phase === 'settle' && (pose === 'stand' ? st.t > 0.15 : b > 0.5));
      let [aL, aR] = armsOn ? armsOf(sp) : (['rest', 'rest'] as [ArmKind, ArmKind]);
      let prop: 'can' | null = null;
      // ---- scripted one-offs
      if (doing) {
        const t = st.t;
        if (sp.act === 'fridge') { if (t < 0.7) { aL = aR = 'rest'; } else if (t < 2.0) { aL = aR = 'reach'; } else if (t < 2.8) { aL = 'rest'; aR = 'rest'; prop = 'can'; } else if (t < 5.6) { aL = 'rest'; aR = 'drink'; prop = 'can'; } else { aL = aR = 'rest'; prop = 'can'; } }
        if (sp.act === 'drink') { if (t < 1.2) { aL = aR = 'reach'; } else if (t < 4.2) { aL = 'rest'; aR = 'drink'; prop = 'can'; } else { aL = aR = 'rest'; prop = 'can'; } }
        if (sp.act === 'outfit') { yawOff = ease(t / 2.4) * Math.PI * 2; if (!st.swapped && t > 1.2) { st.swapped = true; st.outfit = (st.outfit + 1 + Math.floor(Math.random() * 5)) % OUTFITS_PRESET.length; fig.dress(OUTFITS_PRESET[st.outfit].wear); const h = v3(me.x, 1.1, me.z); for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; spawn('spark', h.clone(), v3(Math.sin(a) * 0.9, 0.2 + Math.random() * 0.6, Math.cos(a) * 0.9), 0.7, 0.09); } } }
      }
      // ---- the shower: clothes off behind a burst of steam once inside, and back on the moment they step out (finish() covers every way of being interrupted)
      const bare = doing && sp.act === 'shower';
      if (bare !== !!fig.bare) { fig.undress?.(bare); for (let k = 0; k < 14; k++) spawn('steam', v3(me.x + rnd(0.25), 0.35 + (k / 14) * 1.2, me.z + rnd(0.2)), v3(rnd(0.15), 0.2, rnd(0.15)), 0.9, 0.22, 0.45); }
      // ---- effects
      if (doing) {
        const head = fig.head().getWorldPosition(v3());
        if (sp.act === 'wash' && sp.fx) every('w', 28, dt, () => spawn('drop', v3(sp.fx!.x + rnd(0.015), sp.fx!.y, sp.fx!.z + rnd(0.015)), v3(0, -0.9, 0), 0.16, 0.045));
        if (sp.act === 'shower' && sp.fx) { every('s', 70, dt, () => spawn('drop', v3(sp.fx!.x + rnd(0.17), sp.fx!.y, sp.fx!.z + rnd(0.17)), v3(0, -2.6, 0), 0.72, 0.05)); every('st', 9, dt, () => spawn('steam', v3(sp.fx!.x + rnd(0.3), 0.7 + Math.random() * 0.9, sp.fx!.z + rnd(0.2)), v3(0, 0.3, 0), 1.6, 0.18, 0.5)); }
        if (sp.act === 'cook' && sp.fx) every('c', 5, dt, () => spawn('steam', v3(sp.fx!.x + rnd(0.08), sp.fx!.y, sp.fx!.z + rnd(0.08)), v3(0, 0.35, 0), 1.4, 0.12, 0.35));
        if (sp.act === 'soak') every('b', 3, dt, () => spawn('steam', v3(me.x + rnd(0.3), 0.55, me.z + rnd(0.3)), v3(0, 0.25, 0), 1.6, 0.1, 0.3));
        if (sp.act === 'piano') every('n', 1.6, dt, () => spawn('note', v3(head.x + rnd(0.4), head.y + 0.3, head.z + rnd(0.4)), v3(rnd(0.1), 0.35, rnd(0.1)), 2.2, 0.2));
        if (sp.act === 'lie') { sleeping += dt; if (sleeping > 3) every('z', 0.7, dt, () => spawn('zzz', v3(head.x, head.y + 0.25, head.z), v3(0.05, 0.3, 0), 2.4, 0.18, 0.12)); } else sleeping = 0;
      }
      // ---- pose
      const bl = pose === 'lie' ? b : 0, standFeet: [THREE.Vector3, THREE.Vector3] = [v3(-0.105, 0.04, 0.02), v3(0.105, 0.04, 0.02)];
      let hip: number | undefined, feet: [THREE.Vector3, THREE.Vector3] | undefined;
      if (pose === 'sit' && b > 0) {
        hip = STAND_HIP + ((sp.y ?? 0.5) / fig.size - STAND_HIP) * b; const sf = [v3(-0.12, (sp.fy ?? 0.04) / fig.size, (sp.fz ?? 0.5) / fig.size), v3(0.12, (sp.fy ?? 0.04) / fig.size, (sp.fz ?? 0.5) / fig.size)];
        if (sp.act === 'piano') sf[1].y = 0.1;
        feet = [standFeet[0].clone().lerp(sf[0], b), standFeet[1].clone().lerp(sf[1], b)];
      } else if (pose === 'cycle' && b > 0) {
        hip = STAND_HIP + ((sp.y ?? 1) / fig.size - STAND_HIP) * b; const ph = me.t * 6.5, pf = [0, 1].map((i) => v3(i ? 0.11 : -0.11, 0.36 + 0.15 * Math.sin(ph + i * Math.PI), 0.2 + 0.15 * Math.cos(ph + i * Math.PI)));
        feet = [standFeet[0].clone().lerp(pf[0], b), standFeet[1].clone().lerp(pf[1], b)];
      }
      const leanT = (sp.lean ?? spec.lean) * (pose === 'stand' ? (armsOn ? 1 : 0) : b);
      const sleepy = pose === 'lie' && sleeping > 2 ? 1 : 0;
      fig.group.position.set(me.x, (pose === 'lie' ? (sp.y ?? 0.7) * b : 0) + lift, me.z); fig.group.rotation.set(-Math.PI / 2 * bl, me.yaw + yawOff, 0, 'YXZ');
      const lk = doing || (st.phase === 'settle' && b > 0.5) ? lookOf(sp) : null;
      const wob = lk && (sp.act === 'mirror' || sp.act === 'look') ? v3(Math.sin(me.t * 0.9) * 0.05, Math.sin(me.t * 0.6) * 0.03, 0) : null;
      const f: Frame = {
        t: me.t, dt, seed: 3, speed, phase: me.phase, lean: leanT, armL: { kind: aL }, armR: { kind: aR }, look: lk && wob ? lk.add(wob) : lk, mood: spec.mood, blink: sleepy ? 1 : blink(me.t, 3),
        gesture: doing && GESTURY.has(sp.act) ? idleGesture(me.t, 5) : null, hip, feet, prop,
      };
      fig.animate(f);
      return true;
    },
  };
  return api;
}
export type Activity = ReturnType<typeof createActivity>;
