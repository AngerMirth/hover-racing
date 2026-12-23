import type { SaveGame } from '../core/types.ts';
import { DEFAULT_CONFIG } from './config.ts';
import { createWorld } from './generate.ts';
import { ensureRival } from './rival.ts';
import { hash } from './rng.ts';

/**
 * Makes sure a save carries a world. A version-1 save (no world) is upgraded in place by building a fresh world around its team and driver;
 * the player's league comes from the career. Idempotent. Never touches the career data itself.
 */
export function ensureWorld(save: SaveGame, seed = hash(save.career.team.id, save.career.driver.id, Date.now())): SaveGame {
  if (!save.world) {
    const config = DEFAULT_CONFIG, leagueId = config.leagues.some((l) => l.id === save.career.league) ? save.career.league : 'feeder';
    save.career.league = leagueId;
    save.world = createWorld(seed, config, { team: save.career.team, driver: save.career.driver, leagueId });
  }
  ensureRival(save.world); // a world saved before rivals existed gets one
  save.version = 2;
  return save;
}
