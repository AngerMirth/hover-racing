/**
 * Pure animation timelines for the illustrated scenes. Everything is a function of the game clock `t`, so a paused game freezes the scene,
 * nothing needs saving, and it is cheap to test. Randomness is hashed from the slot number (the same "random" pattern every run).
 */
export const hash = (n: number) => { let x = Math.imul(n | 0, 0x9e3779b1) ^ 0x85ebca6b; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x ^= x >>> 12; return ((x >>> 0) % 100000) / 100000; };
export const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/**
 * Per-actor seed: every behaviour below takes one, so two characters never blink or glance in step. Seed 0 is the original pattern;
 * any other seed shifts both the clock and the hashed choices.
 */
const shift = (t: number, seed: number) => t + seed * 1.37;
const salt = (seed: number) => seed * 7919;

/** 0 = eyes open, 1 = closed. A blink every ~3 s at an irregular moment, a quarter of them double. */
export function blink(t0: number, seed = 0) {
  const t = shift(t0, seed), o = salt(seed), SLOT = 3.2, k = Math.floor(t / SLOT), u = t - k * SLOT, at = 0.4 + hash(k + o) * 2.2, double = hash(k + 777 + o) < 0.25;
  const one = (s: number) => { const d = (u - s) / 0.17; return d < 0 || d > 1 ? 0 : Math.sin(d * Math.PI); };
  return Math.min(1, one(at) + (double ? one(at + 0.3) : 0));
}
/** Where the mechanic looks: -1 toward the car, +1 toward the viewer's right, 0 straight ahead; eased in and out. Looks at the car most often. */
export function glance(t0: number, seed = 0) {
  const t = shift(t0, seed), o = salt(seed), SLOT = 6.5, k = Math.floor(t / SLOT), u = t - k * SLOT, at = 0.8 + hash(k + 31 + o) * 2.5, len = 1.4 + hash(k + 63 + o) * 1.6;
  if (hash(k + 99 + o) < 0.2) return 0;
  const dir = hash(k + 5 + o) < 0.75 ? -1 : 1, e = smooth((u - at) / 0.35) * (1 - smooth((u - at - len) / 0.4));
  return dir * e;
}
/** Head sway in degrees: a slow idle roll plus a turn into the glance. */
export const headRoll = (t: number, seed = 0) => Math.sin(t * 0.5 + seed) * 1.3 + Math.sin(t * 0.23 + 1 + seed * 2) * 0.8 + glance(t, seed) * 3.2;
/** Sunlight strength 0.72..1: a slow drift, and every so often a cloud passes (the light dims and returns). */
export function sun(t: number) {
  const P = 17, k = Math.floor(t / P), u = t - k * P, start = 2 + hash(k + 11) * 8, cloud = smooth((u - start) / 1.2) * (1 - smooth((u - start - 2.2) / 1.4));
  return 0.95 + Math.sin(t * 0.4) * 0.03 + Math.sin(t * 1.1 + 1) * 0.02 - cloud * 0.22;
}
/** Pendulum sway of a hanging lamp, in degrees. */
export const lampSway = (t: number, phase: number) => Math.sin(t * 0.9 + phase) * 1.3 + Math.sin(t * 0.37 + phase * 2) * 0.6;
/** A hover racer crossing the open door: progress 0..1 during a 4.5 s pass every 14 s, else -1. */
export function flyby(t: number) { const u = t % 14; return u < 4.5 ? u / 4.5 : -1; }
/** Dust motes drifting in the sunlight: n motes, each {x,y,r,a} inside the box, in the box's own units. */
export function motes(t: number, n: number, w: number, h: number) {
  return Array.from({ length: n }, (_, i) => {
    const sp = 5 + hash(i + 1) * 9, ph = hash(i + 200) * 6.28, y = (((hash(i + 40) * h - t * sp) % h) + h) % h;
    return { x: hash(i + 90) * w + Math.sin(t * (0.3 + hash(i + 3) * 0.5) + ph) * 14, y, r: 1.2 + hash(i + 7) * 2.2, a: (0.25 + 0.55 * Math.abs(Math.sin(t * (0.8 + hash(i + 13)) + ph))) * Math.sin((y / h) * Math.PI) };
  });
}

/**
 * A scheduled minor event: once per `period` seconds one run of `dur` seconds starts at a hashed moment inside the slot.
 * Returns progress 0..1 while it runs, else -1. `key` decorrelates event kinds; `first` pins the start of the first slot (the visit's "spotlight").
 */
export function evt(u: number, period: number, dur: number, key: number, first?: number) {
  if (u < 0) return -1;
  const k = Math.floor(u / period), s = first !== undefined && k === 0 ? Math.min(first, period - dur) : hash(k * 13 + key * 101) * (period - dur), x = u - k * period - s;
  return x < 0 || x >= dur ? -1 : x / dur;
}
/** Which slot an event belongs to (for per-run choices such as direction). */
export const evtSlot = (u: number, period: number) => Math.max(0, Math.floor(u / period));
/** Runs completed so far plus the eased fraction of the current run: for effects that leave something changed (clouds blown along). */
export function evtAccum(u: number, period: number, dur: number, key: number, first?: number) {
  if (u < 0) return 0;
  const k = Math.floor(u / period), s = first !== undefined && k === 0 ? Math.min(first, period - dur) : hash(k * 13 + key * 101) * (period - dur);
  return k + smooth((u - k * period - s) / dur);
}
/** A fluorescent tube stuttering: brightness 0.12..1 across an event's progress, settling at 1. */
export function flicker(p: number) { if (p < 0 || p > 0.88) return 1; return hash(Math.floor(p * 15) + 5) < 0.5 ? 0.12 : 1; }

export const GESTURES = ['nod', 'shrug', 'lean', 'sigh', 'tilt', 'lookUp', 'shake'] as const;
export type Gesture = (typeof GESTURES)[number];
/** An idle gesture: one slot in four-fifths of 6.5 s slots holds a 1.8 s gesture chosen by hash. */
export function idleGesture(u0: number, seed = 0): { name: Gesture; p: number } | null {
  if (u0 < 3) return null;
  const u = shift(u0, seed), o = salt(seed), SLOT = 6.5, k = Math.floor(u / SLOT), x = u - k * SLOT, at = 0.5 + hash(k + 400 + o) * 3.5;
  if (hash(k + 450 + o) < 0.25 || x < at || x > at + 1.8) return null;
  return { name: GESTURES[Math.floor(hash(k + 500 + o) * GESTURES.length)], p: (x - at) / 1.8 };
}
/** Body offsets (px in the 1600x900 scene) for a gesture at progress p. */
export function gesturePose(name: Gesture, p: number) {
  const env = Math.sin(Math.PI * Math.min(1, Math.max(0, p))), o = { dx: 0, dy: 0, head: 0, headDy: 0, lookY: 0 };
  switch (name) {
    case 'nod': o.headDy = 8 * Math.sin(p * Math.PI * 3) * env; o.head = 1.5 * Math.sin(p * Math.PI * 3); break;
    case 'shrug': o.dy = -10 * env; o.head = -3.5 * env; break;
    case 'lean': o.dx = -16 * env; o.head = -2.5 * env; break;
    case 'sigh': o.dy = 7 * env * env; o.headDy = 5 * env; break;
    case 'tilt': o.head = 5 * env; break;
    case 'lookUp': o.head = -3 * env; o.lookY = -6 * env; break;
    case 'shake': o.head = 4.5 * Math.sin(p * Math.PI * 4) * (1 - p); break;
  }
  return o;
}
/** A hover racer passing the door: slot index and progress (period seconds apart, `dur` seconds long). */
export function pass(u: number, period: number, dur: number) { const k = Math.floor(u / period), x = u - k * period; return { k, p: x < dur ? x / dur : -1 }; }

/** What a character is doing with their hands: a default stance, and now and then a different activity for a few seconds. */
export type Activity = 'crossed' | 'hips' | 'tablet' | 'tool';
export const ACTIVITIES: readonly Activity[] = ['hips', 'tablet', 'tool'];
/** Slots of ~17 s; in about two of three the character takes up one of `choices` for 6-10 s at a hashed moment (never in the first 4 s). */
export function activity(u0: number, seed = 0, choices: readonly Activity[] = ACTIVITIES): { name: Activity; p: number } {
  const u = shift(u0, seed), o = salt(seed), SLOT = 17, k = Math.floor(u / SLOT), x = u - k * SLOT, at = 1 + hash(k + 610 + o) * 5, len = 6 + hash(k + 620 + o) * 4;
  if (u0 < 4 || hash(k + 630 + o) < 0.35 || x < at || x > at + len) return { name: 'crossed', p: 0 };
  return { name: choices[Math.floor(hash(k + 640 + o) * choices.length) % choices.length], p: (x - at) / len };
}
/** Where a character looks: x -1 (toward the car) .. +1 (viewer's right), y -1 (up) .. +1 (down). */
export interface Gaze { x: number; y: number }
