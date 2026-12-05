/**
 * Pure animation timelines for the illustrated scenes. Everything is a function of the game clock `t`, so a paused game freezes the scene,
 * nothing needs saving, and it is cheap to test. Randomness is hashed from the slot number (the same "random" pattern every run).
 */
const hash = (n: number) => { let x = Math.imul(n | 0, 0x9e3779b1) ^ 0x85ebca6b; x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d); x ^= x >>> 12; return ((x >>> 0) % 100000) / 100000; };
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

/** 0 = eyes open, 1 = closed. A blink every ~3 s at an irregular moment, a quarter of them double. */
export function blink(t: number) {
  const SLOT = 3.2, k = Math.floor(t / SLOT), u = t - k * SLOT, at = 0.4 + hash(k) * 2.2, double = hash(k + 777) < 0.25;
  const one = (s: number) => { const d = (u - s) / 0.17; return d < 0 || d > 1 ? 0 : Math.sin(d * Math.PI); };
  return Math.min(1, one(at) + (double ? one(at + 0.3) : 0));
}
/** Where the mechanic looks: -1 toward the car, +1 toward the viewer's right, 0 straight ahead; eased in and out. Looks at the car most often. */
export function glance(t: number) {
  const SLOT = 6.5, k = Math.floor(t / SLOT), u = t - k * SLOT, at = 0.8 + hash(k + 31) * 2.5, len = 1.4 + hash(k + 63) * 1.6;
  if (hash(k + 99) < 0.2) return 0;
  const dir = hash(k + 5) < 0.75 ? -1 : 1, e = smooth((u - at) / 0.35) * (1 - smooth((u - at - len) / 0.4));
  return dir * e;
}
/** Head sway in degrees: a slow idle roll plus a turn into the glance. */
export const headRoll = (t: number) => Math.sin(t * 0.5) * 1.3 + Math.sin(t * 0.23 + 1) * 0.8 + glance(t) * 3.2;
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
