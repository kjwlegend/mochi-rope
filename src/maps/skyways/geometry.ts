import type { SkyId } from '../../../shared/skyRules';
import { type PixelTerrain, TerrainMat } from '../../engine/physics/PixelTerrain';
import type { Mover, Wind, WindBend } from '../../game/SkyMechanics';
import type { Landmark } from '../../i18n/switchbackText';
import type { BiomeId } from '../BiomeTheme';

export type XY = [x: number, y: number];
export type Form = (terrain: PixelTerrain) => void;
export interface SkyRoute {
  id: SkyId;
  biome: BiomeId;
  width: number;
  water: number;
  /** Race order only. All the terrain is built from the independent solids below. */
  line: [x: number, y: number, marker?: Landmark | 'star'][];
  rock: Form[];
  pins: [x: number, y: number, radius?: number][];
  movers?: Mover[];
  winds?: Wind[];
  bends?: WindBend[];
  rings?: [x: number, y: number, angle: number, impulse?: number][];
  pads?: [x: number, y: number, face: 'floor' | 'left' | 'right', angle: number, power?: number][];
  gates?: [x: number, y: number, w: number, h: number][];
}

const rad = Math.PI / 180;

export function polygon(...v: XY[]): Form {
  return t => t.fillPolygon(v.map(([x, y]) => ({ x, y })), TerrainMat.Dirt);
}

export function shelf(x: number, y: number, half: number, depth: number): Form {
  return polygon([x - half, y], [x + half, y], [x + half * 0.78, y + 22],
    [x + half * 0.3, y + depth * 0.8], [x - half * 0.22, y + depth], [x - half * 0.82, y + 28]);
}

export function gem(x: number, y: number, w: number, h: number): Form {
  return polygon([x, y - h], [x + w, y], [x, y + h], [x - w, y]);
}

export function disk(x: number, y: number, radius: number): Form {
  return t => t.fillCircle(x, y, radius, TerrainMat.Dirt);
}

export function gear(x: number, y: number, radius: number, teeth: number): Form {
  const rim: XY[] = [];
  for (let i = 0; i < teeth; i++) {
    for (const d of [-0.35, -0.19, 0.19, 0.35]) {
      const a = (i + d) * 2 * Math.PI / teeth;
      const r = radius * (Math.abs(d) < 0.2 ? 1 : 0.79);
      rim.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
    }
  }
  return polygon(...rim);
}

export function wall(x: number, y: number, w: number, h: number): Form {
  return t => t.fillRect(x, y, w, h, TerrainMat.Dirt);
}

export function beam(radius: number, ...points: XY[]): Form {
  return t => {
    for (let i = 1; i < points.length; i++) {
      t.fillCapsule(...points[i - 1], ...points[i], radius, TerrainMat.Dirt);
    }
  };
}

export function arc(x: number, y: number, rx: number, ry: number, from: number, to: number, r: number): Form {
  const n = Math.ceil(Math.abs(to - from) / 6);
  const points: XY[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (from + (to - from) * i / n) * rad;
    points.push([x + rx * Math.cos(a), y + ry * Math.sin(a)]);
  }
  return beam(r, ...points);
}

export function rail(x: number, y: number, dx: number, dy: number, period: number,
  phase: number, radius: number, halfX = 0, halfY = 0): Mover {
  return { kind: 'rail', x, y, dx, dy, halfX, halfY, period, phase, radius };
}

export function bob(x: number, y: number, length: number, degrees: number, period: number,
  phase: number, radius: number): Mover {
  return { kind: 'bob', x, y, length, swing: degrees * rad, period, phase, radius };
}

export function orbit(x: number, y: number, rx: number, ry: number, period: number,
  phase: number, radius: number): Mover {
  return { kind: 'orbit', x, y, rx, ry, period, phase, radius };
}

export function rotor(x: number, y: number, length: number, period: number,
  phase: number, radius: number): Mover {
  return { kind: 'rotor', x, y, length, period, phase, radius };
}

export function wind(x: number, y: number, w: number, h: number, ax: number, ay: number): Wind {
  return { x, y, w, h, ax, ay };
}

export function bend(x: number, y: number, radius: number, halfWidth: number,
  from: number, to: number, thrust = 680): WindBend {
  return { x, y, radius, halfWidth, start: from * rad, sweep: (to - from) * rad, thrust };
}

export function weave(x: number, y: number, rx: number, ry: number, period: number,
  phase: number, radius: number, vertical = false): Mover {
  return { kind: 'weave', x, y, rx, ry, period, phase, radius, vertical };
}
