// Commands are separate from keys, so touch controls can send the same commands later.
export interface Commands { steer: number; throttle: number }
export const BINDINGS: Record<string, 'left' | 'right' | 'forward' | 'reverse' | 'ride' | 'pause' | 'pit'> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'reverse', ArrowDown: 'reverse', Space: 'ride', KeyP: 'pause', KeyB: 'pit', Escape: 'pause',
};
export function createInput(on: { ride(): void; pause(): void; paused(): boolean; pit?(): void }) {
  const held = new Set<string>();
  const paint = () => document.querySelectorAll<HTMLElement>('[data-key]').forEach((e) => e.classList.toggle('on', held.has(e.dataset.key!)));
  addEventListener('keydown', (e) => {
    const a = BINDINGS[e.code]; if (!a) return;
    const t = e.target as HTMLElement;
    if (t.closest('textarea, input, select')) return;
    if (a === 'ride' && t.closest('button')) t.blur();
    e.preventDefault();
    if (a === 'pause') { if (!e.repeat) on.pause(); return; }
    if (on.paused()) return;
    if (a === 'ride' && !e.repeat) on.ride();
    if (a === 'pit') { if (!e.repeat) on.pit?.(); return; }
    held.add(a); paint();
  });
  addEventListener('keyup', (e) => { const a = BINDINGS[e.code]; if (a) { if (a === 'ride') e.preventDefault(); held.delete(a); paint(); } });
  addEventListener('blur', () => { held.clear(); paint(); });
  return {
    read: (): Commands => ({ steer: (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0), throttle: (held.has('forward') ? 1 : 0) - (held.has('reverse') ? 1 : 0) }),
    clear: () => { held.clear(); paint(); },
  };
}
