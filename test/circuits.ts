import { type Layout } from '../src/race/track.ts';
/** Synthetic circuits used only to test balance: pure characters, no scenery. The Proving Loop serves as the mixed one. */
export const FAST: Layout = {
  id: 'fast', name: 'Test: fast and open', scale: 1, start: 150, baseHalf: 13,
  points: [[0, -200], [0, 100], [0, 400], [40, 560], [160, 650], [320, 650], [430, 560], [460, 430], [470, 250], [500, 100], [520, -100], [470, -260], [340, -330], [180, -320], [60, -280]],
};
export const TECH: Layout = {
  id: 'tech', name: 'Test: tight and technical', scale: 1.5, start: 60, baseHalf: 13,
  points: [[0, 0], [0, 100], [45, 165], [120, 175], [150, 115], [215, 95], [265, 145], [255, 235], [195, 275], [120, 295], [70, 355], [125, 425], [225, 415], [300, 355], [375, 375], [420, 305], [395, 225], [415, 140], [375, 65], [295, 25], [220, 45], [150, 0], [95, -45], [40, -35]],
};
