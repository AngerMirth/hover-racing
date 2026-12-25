/** The rival's page in the notebook: where you stand in words, what you both remember, and what people around you have noticed. */
import { bondOf, moodOf, recall, standing } from './people.ts';
import type { SaveGame } from '../core/types.ts';

export function rivalPage(save: SaveGame) {
  const w = save.world, id = w?.rivalId;
  if (!w || !id || !w.drivers[id]) return null;
  const b = bondOf(w, id), f = b.feel, name = w.drivers[id].name.split(' ')[0];
  // others tell you: only when there is something to see
  const mechanic = f.resentment >= 70 ? `Watch yourself out there. ${name} isn’t racing you any more, they’re hunting you.`
    : f.resentment >= 55 ? `${name} walked past the garage this morning and didn’t even look in. That’s not like them.`
    : moodOf(b) === 'warm' ? `${name} was asking after you. Trying very hard to sound like they weren’t.`
    : f.trust >= 55 ? `Have you noticed ${name} leaves you room now? I have.` : '';
  return { name: w.drivers[id].name, standing: standing(b), mechanic, last: b.last ?? '', memories: b.memories.slice(-8).reverse().map(recall) };
}
