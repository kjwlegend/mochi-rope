import { afterEach, describe, expect, it, vi } from 'vitest';
import { BIOME_THEMES, type BiomeTheme } from '../../../maps/BiomeTheme';
import type { CourseData } from '../../../maps/SandboxMap';
import { Renderer } from '../Renderer';

// Observe the alpha on the actual fill/stroke, including the inner per-mote
// branch. Checking only the value at the start of the layer misses overrides.
function drawWeather(theme: BiomeTheme, reduce: boolean): number[] {
  vi.stubGlobal('document', { createElement: () => ({}) });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }) });
  const renderer = new Renderer({} as HTMLCanvasElement);
  const samples: number[] = [];
  const stack: number[] = [];
  const ctx = {
    globalAlpha: 1,
    save() { stack.push(this.globalAlpha); },
    restore() { this.globalAlpha = stack.pop()!; },
    fill() { samples.push(this.globalAlpha); },
    stroke() { samples.push(this.globalAlpha); },
    translate() {}, rotate() {}, beginPath() {}, arc() {},
    moveTo() {}, lineTo() {}, ellipse() {},
  };
  const course = { terrain: { width: 4000, waterLevel: 2200 } } as CourseData;
  renderer['drawAmbientWeather'](ctx as unknown as CanvasRenderingContext2D, course,
    -100, 4100, -100, 2300, 8, theme);
  expect(ctx.globalAlpha).toBe(1);
  return samples;
}

afterEach(() => vi.unstubAllGlobals());
describe('atmospheric contrast during play', () => {
  for (const theme of Object.values(BIOME_THEMES)) {
    it('keeps ' + theme.weatherKind + ' behind the action and respects reduced motion', () => {
      const normal = drawWeather(theme, false);
      const reduced = drawWeather(theme, true);
      expect(normal.length).toBeGreaterThan(0);
      expect(Math.min(...normal)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...normal)).toBeLessThanOrEqual(0.68);
      expect(Math.max(...normal)).toBeGreaterThan(0.1);
      expect(reduced).toHaveLength(normal.length);
      for (const [i, alpha] of reduced.entries()) expect(alpha).toBeCloseTo(normal[i] * 0.28 / 0.68);
    });
  }
});
