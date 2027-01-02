import type { GhostFrame } from '../game/GhostSystem';
import { raceDeltaMs } from '../game/RaceStorage';

type Splits = Record<number, number>;
export interface RunPoint {
  /** Null denotes the finish line. */
  id: number | null;
  current?: number;
  previous?: number;
  deltaMs: number | null;
  sectionMs: number | null;
  from: number | null;
}

function visits(ids: number[], splits: Splits, finish: number) {
  return ids.filter(id => Number.isFinite(splits[id]) && splits[id] >= 0 && splits[id] <= finish + 0.0005)
    .sort((a, b) => splits[a] - splits[b]);
}

/** Checkpoints can be skipped or visited out of order. A section comparison
 * requires the same adjacent endpoints in both actual visit sequences. */
export function compareRuns(
  ids: number[], now: Splits, prior: Splits, finish: number, best: number | null
) {
  const currentPath = visits(ids, now, finish);
  const previousPath = best == null ? [] : visits(ids, prior, best);
  const changed = best !== null && (currentPath.length !== previousPath.length ||
    currentPath.some((id, i) => previousPath[i] !== id));
  const rows: RunPoint[] = [...ids, null].map(id => {
    const a = id === null ? currentPath.length : currentPath.indexOf(id);
    const b = id === null ? previousPath.length : previousPath.indexOf(id);
    const current = id === null ? finish : a < 0 ? undefined : now[id];
    const previous = id === null ? best ?? undefined : b < 0 || best === null ? undefined : prior[id];
    const deltaMs = current == null || previous == null ? null : raceDeltaMs(current, previous);
    const from = currentPath[a - 1] ?? null;
    const aligned = a >= 0 && b >= 0 && from === (previousPath[b - 1] ?? null);
    const sectionMs = deltaMs === null || !aligned ? null :
      deltaMs - (from === null ? 0 : raceDeltaMs(now[from], prior[from]));
    return { id, current, previous, deltaMs, sectionMs, from };
  });
  let tiedPrefix = 0;
  for (const id of currentPath) {
    if (previousPath[tiedPrefix] !== id || raceDeltaMs(now[id], prior[id])) break;
    tiedPrefix++;
  }
  const gained = rows.filter(r => r.sectionMs !== null && r.sectionMs < 0)
    .sort((a, b) => a.sectionMs! - b.sectionMs!)[0];
  return { changed, rows, tiedPrefix, gained, currentPath, previousPath };
}

type Sample = Pick<GhostFrame, 't' | 'x' | 'y'>;
type Place = { x: number; y: number };

function complete(frames: Sample[], finish: number | null) {
  if (finish === null || frames.length < 2) return false;
  const last = frames.at(-1)!;
  // A storage quota fallback or a run longer than the ghost limit may have
  // only its opening frames. Never draw a line to a missing finish.
  return frames[0].t >= 0 && frames[0].t <= 0.1 && Math.abs(last.t - finish) <= 0.002 &&
    frames.every((p, index) => Number.isFinite(p.x) && Number.isFinite(p.y) &&
      Number.isFinite(p.t) && (!index || p.t >= frames[index - 1].t));
}

/** Project both ghosts with one scale so the paths stay directly comparable. */
export function routeDrawing(
  current: Sample[], previous: Sample[], finish: number, best: number | null, rows: RunPoint[]
) {
  if (!complete(current, finish)) return null;
  const reference = complete(previous, best) ? previous : [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const frames of [current, reference]) {
    for (const p of frames) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  const w = maxX - minX, h = maxY - minY;
  if (Math.max(w, h) < 1) return null;
  const scale = Math.min(303 / Math.max(w, 1), 245 / Math.max(h, 1));
  const point = (p: Place) => ({
    x: +(180 + (p.x - minX - w / 2) * scale).toFixed(1),
    y: +(150 + (p.y - minY - h / 2) * scale).toFixed(1),
  });
  function path(frames: Sample[]) {
    let last: Place | null = null;
    let d = '';
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i], prior = frames[i - 1], p = point(f);
      // Split discontinuities at respawns or missing samples instead of
      // inventing a diagonal shortcut across the level.
      const separate = !prior || f.t - prior.t > 0.15 ||
        Math.hypot(f.x - prior.x, f.y - prior.y) > Math.max(80, (f.t - prior.t) * 1900);
      if (!separate && last && i !== frames.length - 1 &&
        Math.hypot(p.x - last.x, p.y - last.y) < 0.68) continue;
      d += `${separate ? 'M' : 'L'}${p.x} ${p.y}`;
      last = p;
    }
    return d;
  }

  function markers(frames: Sample[], run: 'current' | 'previous') {
    if (!frames.length) return [];
    return rows.flatMap(row => {
      const t = row[run];
      if (row.id === null || t === undefined) return [];
      const nearest = frames.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a);
      return Math.abs(nearest.t - t) > 0.08 ? [] : [{ id: row.id, ...point(nearest) }];
    });
  }
  return {
    current: path(current), previous: path(reference),
    start: point(current[0]), finish: point(current.at(-1)!),
    markers: markers(current, 'current'), previousMarkers: markers(reference, 'previous'),
  };
}
