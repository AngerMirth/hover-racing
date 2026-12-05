import * as THREE from 'three';

/**
 * One source of truth for the game's look (2D and 3D). Daylight "golden hour" world, inked outlines, stepped light, cool shadows.
 * The CSS custom properties are generated from here (`applyTokens`), the SVG scenes import the same constants, and the 3D lights read the
 * same key-light direction, so a shadow in a painted room and a shadow under a 3D car fall the same way.
 */
export const INK = '#14121f';
export const PALETTE = {
  ink: INK,
  sun: '#ffc23d', ember: '#ff6b3d', signal: '#e8412f', cobalt: '#2f6fe0', teal: '#14c4b8', mint: '#7be0b8', plum: '#6a3fa0',
  paper: '#fff3d6', steel: '#8c9bb0', steelDark: '#3b4658', sky: '#6bb8ff', skyLow: '#ffd9a0', haze: '#f6c58a',
  shadow: '#3c3a82', shadowSoft: '#6b63b8', bounce: '#ffb870',
} as const;

/** Direction the sunlight comes FROM, in world space (x right, y up, z toward the viewer): high, from the left and slightly in front. */
export const LIGHT_DIR = new THREE.Vector3(-0.55, 0.78, 0.42).normalize();
/** The same direction as a 2D screen offset, for painted shadows: a shadow falls opposite to the light, so right and a little down. */
export const SHADOW_2D = { x: 0.62, y: 0.2 };

export const LIGHT = { key: '#ffe0b0', keyPower: 2.6, sky: '#8cc4ff', ground: '#8a5a7a', hemi: 0.95 };

/** Pixel weight of the outlines on 3D shapes (before pixel ratio). */
export const OUTLINE_PX = 2.2;

export function applyTokens(root: HTMLElement = document.documentElement) {
  for (const [k, v] of Object.entries(PALETTE)) root.style.setProperty(`--${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}`, v);
}
