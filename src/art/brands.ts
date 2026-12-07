import * as THREE from 'three';
import { canvas } from './kit.ts';
import { LIVERIES } from '../core/build.ts';
import { INK } from './tokens.ts';

/**
 * The fictional sport's commercial world. Teams carry their livery colours; manufacturers are the engine makers; the series and a few sponsors are
 * placeholders invented for the venue (flagged in the development record). Every wordmark is drawn here so signs, walls, screens and flags share one identity.
 */
export interface Brand { id: string; name: string; c1: string; c2: string; fg: string; glyph: number; kind: 'series' | 'title' | 'sponsor' | 'maker' | 'team' }

const TEAMS: [string, string, string][] = [['halverson', 'HALVERSON', 'crimson'], ['okka', 'OKKA', 'ember'], ['meridian', 'MERIDIAN', 'glacier'], ['vanta', 'VANTA', 'nightjar'], ['nova', 'NOVA', 'verdant'], ['corvid', 'CORVID', 'cobalt'], ['brasa', 'BRASA', 'orchid'], ['tallow', 'TALLOW', 'slate'], ['ridgeline', 'RIDGELINE', 'saffron'], ['quill', 'QUILL', 'marigold']];

export const BRANDS: Record<string, Brand> = {
  hover: { id: 'hover', name: 'HOVER RACING', c1: '#14121f', c2: '#ffc23d', fg: '#fff3d6', glyph: 3, kind: 'series' },
  aurelia: { id: 'aurelia', name: 'AURELIA', c1: '#ff6b3d', c2: '#fff3d6', fg: '#14121f', glyph: 0, kind: 'title' },
  ferro: { id: 'ferro', name: 'FERRO GRID', c1: '#2f6fe0', c2: '#ffc23d', fg: '#fff3d6', glyph: 1, kind: 'sponsor' },
  skyline: { id: 'skyline', name: 'SKYLINE AIR', c1: '#9fd0ea', c2: '#2f6fe0', fg: '#14121f', glyph: 2, kind: 'sponsor' },
  prism: { id: 'prism', name: 'PRISM MEDIA', c1: '#6a3fa0', c2: '#14c4b8', fg: '#fff3d6', glyph: 4, kind: 'sponsor' },
  cyclone: { id: 'cyclone', name: 'CYCLONE', c1: '#1f4a6e', c2: '#7be0b8', fg: '#fff3d6', glyph: 5, kind: 'maker' },
  lance: { id: 'lance', name: 'LANCE', c1: '#e8412f', c2: '#fff3d6', fg: '#fff3d6', glyph: 6, kind: 'maker' },
};
TEAMS.forEach(([id, name, lv], i) => { const l = LIVERIES[lv]; BRANDS[id] = { id, name, c1: l.base, c2: l.second, fg: l.ink, glyph: i % 7, kind: 'team' }; });
export const TEAM_IDS = TEAMS.map((t) => t[0]);

function glyph(c: CanvasRenderingContext2D, g: number, x: number, y: number, s: number, col: string) {
  c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = s * 0.07; c.beginPath();
  const cx = x + s / 2, cy = y + s / 2, r = s / 2;
  switch (g) {
    case 0: c.arc(cx, cy, r * 0.8, 0, 7); break; // sun disc
    case 1: c.moveTo(cx + r * 0.2, y); c.lineTo(x + s * 0.2, cy + r * 0.1); c.lineTo(cx, cy + r * 0.1); c.lineTo(cx - r * 0.2, y + s); c.lineTo(x + s * 0.8, cy - r * 0.1); c.lineTo(cx, cy - r * 0.1); break; // bolt
    case 2: c.moveTo(x, cy + r * 0.3); c.lineTo(x + s, cy - r * 0.5); c.lineTo(cx + r * 0.2, cy + r * 0.2); c.lineTo(cx, y + s); break; // wing
    case 3: for (const k of [0, 0.45]) { c.moveTo(x + s * k, y); c.lineTo(x + s * (k + 0.35), cy); c.lineTo(x + s * k, y + s); c.lineTo(x + s * (k + 0.2), y + s); c.lineTo(x + s * (k + 0.55), cy); c.lineTo(x + s * (k + 0.2), y); } break; // chevrons
    case 4: c.moveTo(cx, y); c.lineTo(x + s, y + s); c.lineTo(x, y + s); break; // prism
    case 5: c.arc(cx, cy, r * 0.85, 0, 7); c.moveTo(cx + r * 0.45, cy); c.arc(cx, cy, r * 0.45, 0, 7, true); break; // ring
    default: c.moveTo(cx, y); c.lineTo(cx + r * 0.3, cy + r * 0.2); c.lineTo(cx, y + s); c.lineTo(cx - r * 0.3, cy + r * 0.2); break; // lance
  }
  c.closePath(); c.fill('evenodd'); c.stroke();
}

/** Draw one wordmark strip into the box; `sx` squeezes it horizontally (for long, low barrier panels). */
export function drawBrand(c: CanvasRenderingContext2D, b: Brand, x: number, y: number, w: number, h: number, sx = 1) {
  c.save(); c.translate(x, y); c.scale(sx, 1); const W = w / sx;
  c.fillStyle = b.c1; c.fillRect(0, 0, W, h);
  c.fillStyle = b.c2; c.fillRect(0, h * 0.84, W, h * 0.16);
  glyph(c, b.glyph, h * 0.16, h * 0.14, h * 0.6, b.c2 === b.c1 ? b.fg : b.c2);
  c.fillStyle = b.fg; c.font = `italic 700 ${h * 0.5}px 'Chakra Petch','Arial Narrow',sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.name, h * 0.9 + (W - h * 0.9) / 2, h * 0.43, W - h * 1.05);
  c.strokeStyle = INK; c.lineWidth = Math.max(3, h * 0.08); c.strokeRect(0, 0, W, h);
  c.restore();
}

export function brandTexture(b: Brand, w = 512, h = 108) { return canvas(w, h, (c) => drawBrand(c, b, 0, 0, w, h)); }
/** Signs are one-sided: a mirrored wordmark seen from behind looks broken, so the venue adds a plain back to anything flagged `userData.sign`. */
export const brandMaterial = (b: Brand, w = 512, h = 108, side: THREE.Side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ map: brandTexture(b, w, h), side }); m.userData.sign = side === THREE.FrontSide; return m; };

/** A vertical stack of frames for animated boards: the shared texture is stepped by moving `offset.y`. */
export function ledStrip(list: Brand[], w = 512, h = 96) {
  const tex = canvas(w, h * list.length, (c) => list.forEach((b, i) => drawBrand(c, b, 0, (list.length - 1 - i) * h, w, h)));
  tex.repeat.set(1, 1 / list.length); tex.wrapT = THREE.RepeatWrapping; tex.offset.y = 0;
  return { tex, frames: list.length };
}
