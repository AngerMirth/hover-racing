import type { EventKind, World, WorldEvent } from './types.ts';
export type Listener = (e: WorldEvent, w: World) => void;
/** Systems (finance, news, later relationships and sponsors) subscribe to the kinds of event they care about. The bus never changes the world. */
export function createBus() {
  const m = new Map<EventKind | '*', Listener[]>();
  return {
    on(kind: EventKind | '*', fn: Listener) { (m.get(kind) ?? m.set(kind, []).get(kind)!).push(fn); },
    dispatch(w: World, events: WorldEvent[]) { for (const e of events) for (const fn of [...(m.get(e.kind) ?? []), ...(m.get('*') ?? [])]) fn(e, w); },
  };
}
