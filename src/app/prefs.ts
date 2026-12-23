/** Player settings that are not part of the game world: sound, speed blur and anime speed lines. Kept in this browser; toggled from the Handbook. */
export type Pref = 'sound' | 'blur' | 'anime' | 'turbine';
const read = (k: Pref) => { try { return localStorage.getItem(`hover.${k}`) !== '0'; } catch { return true; } };
export const prefs: Record<Pref, boolean> = { sound: read('sound'), blur: read('blur'), anime: read('anime'), turbine: read('turbine') };
export function setPref(k: Pref, on: boolean) {
  prefs[k] = on; try { localStorage.setItem(`hover.${k}`, on ? '1' : '0'); } catch { /* the setting then lasts for this session */ }
  paintPrefs();
}
export function paintPrefs() {
  const set = (id: string, on: boolean, label: string) => { const b = document.getElementById(id); if (b) { b.textContent = `${label}: ${on ? 'on' : 'off'}`; b.setAttribute('aria-pressed', String(on)); } };
  set('mute', prefs.sound, 'Sound'); set('blur', prefs.blur, 'Speed blur'); set('anime', prefs.anime, 'Anime speed lines');
  const t = document.getElementById('dbg-revs'); if (t) { t.textContent = `Throttle revs: ${prefs.turbine ? 'turbine' : 'engine'}`; t.setAttribute('aria-pressed', String(prefs.turbine)); } // testing: which layer answers the throttle
}
