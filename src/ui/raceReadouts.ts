import type { Vec2 } from '../engine/math/Vec2';
import type { WormBody } from '../engine/physics/WormBody';
import type { Camera } from '../engine/render/Camera';

/** Match the canvas transform in CSS pixels. Only mask the small header layer.
 * Fixed controls and their hit targets never move when a hook passes overhead. */
export function raceMask(
  worm: Pick<WormBody, 'pos' | 'rope'>,
  camera: Pick<Camera, 'x' | 'y' | 'zoom'>,
  shake: Vec2,
  width: number,
  height: number,
  safeTop: number
): string {
  const { rope, pos } = worm;
  const pivot = rope.state === 'attached' ? rope.anchors.at(-1)?.pos : undefined;
  const hook = rope.state === 'attached' ? rope.anchors[0]?.pos
    : rope.state !== 'idle' ? rope.tipPos : undefined;

  let mask = '';
  function protect(point: Vec2): void {
    const y = Math.round((point.y - camera.y) * camera.zoom + height * 0.5 + shake.y);
    if (y < -32 || y > safeTop + 116) return;
    const x = Math.round((point.x - camera.x) * camera.zoom + width * 0.5 + shake.x);
    if (x < -32 || x > width + 32) return;
    if (mask) mask += ',';
    const feather = point === pos ? 'transparent 14px, black 28px' : 'transparent 7px, black 13px';
    mask += `radial-gradient(circle at ${x}px ${y}px, ${feather})`;
  }
  if (pivot) protect(pivot);
  if (hook && hook !== pivot) protect(hook);
  protect(pos);
  return mask;
}

/** A route can double back. A later flag does not imply the earlier ones were visited. */
export function remainingFlags(checkpoints: readonly { id: number }[], visited: ReadonlySet<number>): string {
  const groups: string[] = [];
  const ids = checkpoints.map(cp => cp.id).filter(id => !visited.has(id));
  for (let i = 0; i < ids.length; i++) {
    const first = ids[i];
    while (i + 1 < ids.length && ids[i + 1] === ids[i] + 1) i++;
    groups.push(ids[i] === first ? String(first) : first + '–' + ids[i]);
  }
  return groups.join(',');
}

/** A projected location can be very close to the gate before the runner meets
 * all finish conditions. Only the authoritative finish unlocks 100%. */
export function racePercent(runner?: { progress: number; finished: boolean }): number {
  return runner?.finished ? 100 : Math.max(0, Math.min(99, Math.round((runner?.progress ?? 0) * 100)));
}
