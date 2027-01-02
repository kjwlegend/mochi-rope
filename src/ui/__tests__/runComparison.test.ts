import { describe, expect, it } from 'vitest';
import { compareRuns, routeDrawing } from '../runComparison';

describe('finish comparisons', () => {
  it('recognizes the 206 sprint, three ties and two skipped flags without attributing the whole gain to a turn', () => {
    const splits = { 1: 4.092, 2: 6.358, 3: 10.85 };
    const result = compareRuns([1, 2, 3, 4, 5], splits, { ...splits, 4: 14, 5: 25 }, 28.25833, 33.05);
    expect(result.changed).toBe(true);
    expect(result.tiedPrefix).toBe(3);
    expect(result.rows.map(r => r.deltaMs)).toEqual([0, 0, 0, null, null, -4792]);
    expect(result.rows[3].current).toBeUndefined();
    expect(result.rows.at(-1)?.sectionMs).toBeNull();
    expect(result.gained).toBeUndefined();
  });

  it('keeps a collection run with no prior flags separate from a skipped flag', () => {
    const result = compareRuns([1, 2, 3], { 1: 2, 2: 6, 3: 10 }, {}, 14.617, 6.042);
    expect(result.changed).toBe(true);
    expect(result.rows[0]).toMatchObject({ current: 2, previous: undefined, deltaMs: null });
    expect(result.rows.at(-1)).toMatchObject({ deltaMs: 8575, sectionMs: null });
    expect(compareRuns([1], { 1: 1 }, {}, 2, null).changed).toBe(false);
  });

  it('compares intervals in actual visit order with independently rounded endpoints', () => {
    const result = compareRuns([1, 2, 3], { 1: 6.078, 2: 3.1, 3: 7.1 },
      { 1: 3, 2: 4, 3: 7.15 }, 10.00033, 10.4);
    expect(result.rows[0].sectionMs).toBeNull();
    expect(result.rows[2].sectionMs).toBeNull();
    expect(result.gained).toMatchObject({ id: null, from: 3, sectionMs: -350 });
  });

  it('shows no invented trajectory for a cut short or invalid recording and breaks a respawn jump', () => {
    const samples = [{ x: 0, y: 0, t: 0 }, { x: 18, y: 0, t: .04 },
      { x: 418, y: 0, t: .08 }, { x: 438, y: 20, t: .12 }];
    const { rows } = compareRuns([1], { 1: .04 }, { 1: .04 }, .12, .12);
    const result = routeDrawing(samples, samples, .12, .12, rows)!;
    expect(result.current.match(/M/g)).toHaveLength(2);
    expect(result.previous).toBe(result.current);
    expect(result.markers[0].id).toBe(1);
    expect(result.markers).toEqual(result.previousMarkers);
    expect(routeDrawing(samples, [], 60, null, rows)).toBeNull();
    expect(routeDrawing(samples, samples.slice(0, 2), .12, .12, rows)?.previous).toBe('');
    expect(routeDrawing([{...samples[0], x: NaN}, ...samples.slice(1)], [], .12, null, rows)).toBeNull();
  });
});
