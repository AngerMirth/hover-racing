import type { SaveGame } from '../core/types.ts';
import { parseSave } from '../core/build.ts';

// Portable save storage: browser storage always; Claude's artifact database as a second copy when offered.
const KEY = 'hover-racing-save';
type Doc = { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>): Promise<void> };
type Claude = { use(n: string): Promise<any> };
let cloud: Promise<Doc | null> | null = null;

function cloudDoc() {
  return (cloud ??= (async () => {
    const claude = (window as unknown as { claude?: Claude }).claude;
    if (!claude) return null;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = user && (await user.id());
    return db && id ? (db.doc(`data/users/${id}/save`) as Doc) : null;
  })().catch(() => null));
}
const timeout = <T>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]);

export function readLocal(): SaveGame | null {
  try { const t = localStorage.getItem(KEY); return t ? parseSave(t) : null; } catch { return null; }
}
export async function readCloud(): Promise<SaveGame | null> {
  try { const d = await timeout(cloudDoc()); if (!d) return null; const s = await timeout(d.get()); return s.exists ? parseSave(String(s.data()?.json ?? '')) : null; } catch { return null; }
}
export async function write(save: SaveGame): Promise<string> {
  const json = JSON.stringify(save);
  let local = false, remote = false;
  try { localStorage.setItem(KEY, json); local = true; } catch { /* blocked storage */ }
  try { const d = await timeout(cloudDoc()); if (d) { await timeout(d.set({ json, savedAt: save.savedAt })); remote = true; } } catch { /* offline or declined */ }
  if (local && remote) return 'Saved in this browser and to your Claude account.';
  if (remote) return 'Saved to your Claude account. Browser storage is unavailable.';
  if (local) return 'Saved in this browser only. Copy a backup below to keep it safe.';
  return 'Could not save. Copy the backup text below instead.';
}
