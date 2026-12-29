import type { CourseMeta } from './OfficialCourses';
import { TerrainMat } from '../engine/physics/PixelTerrain';

export const THUMB_WIDTH = 320;
export const THUMB_HEIGHT = 112;
export const CAP = 4;

export interface ThumbnailData {
  runs: number[];
  water: number;
  start: number[];
  end: number[];
  stars: number[][];
}

// Sample the exact game terrain once during a production build. The low three
// bits of each run hold the material (including the highlighted rock surface).
export function sampleThumbnail(meta: CourseMeta): ThumbnailData {
  const course = meta.build(true);
  const { width, height, mask, waterLevel } = course.terrain;
  const sx = width / THUMB_WIDTH;
  const sy = height / THUMB_HEIGHT;
  const runs: number[] = [];
  let previous = -1;
  let count = 0;
  for (let py = 0; py < THUMB_HEIGHT; py++) {
    const row = Math.floor(py * sy);
    const above = Math.max(0, row - Math.ceil(sy * 1.4));
    for (let px = 0; px < THUMB_WIDTH; px++) {
      const x = Math.floor(px * sx);
      const mat = mask[row * width + x];
      const color = mat === TerrainMat.Dirt && mask[above * width + x] === TerrainMat.Air ? CAP : mat;
      if (color !== previous) {
        if (count) runs.push((count << 3) | previous);
        previous = color;
        count = 0;
      }
      count++;
    }
  }
  runs.push((count << 3) | previous);
  const pin = ({ x, y }: { x: number; y: number }) => [x / sx, y / sy];
  return { runs, water: waterLevel / sy, start: pin(course.spawn), end: pin(course.finishPos),
    stars: (course.stars ?? []).map(pin) };
}
