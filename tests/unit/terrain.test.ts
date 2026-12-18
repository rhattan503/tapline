import { describe, expect, it } from 'vitest';
import { analyzeProfile, bilinear, decodeTerrarium, sampleRoute, shadeTile, slopeBand, slopeDegrees, TILE, tilePixel, towardTank, pathLength } from '../../src/domain/terrain';

describe('terrain', () => {
  it('decodes Terrarium colours into metres', () => {
    const px = new Uint8ClampedArray(TILE * TILE * 4);
    for (let i = 0; i < TILE * TILE; i++) { px[i * 4] = 128 + 1; px[i * 4 + 1] = 4; px[i * 4 + 2] = 128; } // 1*256 + 4 + 0.5
    expect(decodeTerrarium(px)[0]).toBeCloseTo(260.5, 5);
  });
  it('blends height between pixels', () => {
    const h = new Float32Array(TILE * TILE); for (let x = 0; x < TILE; x++) for (let y = 0; y < TILE; y++) h[y * TILE + x] = x;
    expect(bilinear(h, 10.5, 20.5)).toBeCloseTo(10, 5);
    expect(bilinear(h, 11, 20.5)).toBeCloseTo(10.5, 5);
  });
  it('finds a flat tile flat and a ramp steep', () => {
    const flat = new Float32Array(TILE * TILE).fill(100);
    expect(slopeDegrees(flat, 10)[500]).toBe(0);
    const ramp = new Float32Array(TILE * TILE); for (let x = 0; x < TILE; x++) for (let y = 0; y < TILE; y++) ramp[y * TILE + x] = x * 10; // 1 m per metre = 45°
    expect(slopeDegrees(ramp, 10)[128 * TILE + 100]).toBeCloseTo(45, 3);
    expect(slopeBand(1)).toBe(0); expect(slopeBand(5)).toBe(1); expect(slopeBand(30)).toBe(4);
    const shade = shadeTile(slopeDegrees(ramp, 10));
    expect(shade[3]).toBeGreaterThan(0);
  });
  it('locates a point inside its tile', () => {
    const t = tilePixel(44.1, -121.5, 14);
    expect(t.px).toBeGreaterThanOrEqual(0); expect(t.px).toBeLessThan(TILE);
    expect(t.x).toBeGreaterThan(0);
  });
  it('samples a route every step and keeps both ends', () => {
    const route = [{ lat: 44.1, lon: -121.5 }, { lat: 44.101, lon: -121.5 }];
    const pts = sampleRoute(route, 25);
    expect(pts[0]!.d).toBe(0);
    expect(pts[pts.length - 1]!.d).toBeCloseTo(pathLength(route), 0);
    expect(pts.length).toBeGreaterThan(4);
  });
  it('turns a route so it ends nearer the tank', () => {
    const route = [{ lat: 44.1, lon: -121.5 }, { lat: 44.101, lon: -121.5 }];
    expect(towardTank(route, { lat: 44.1, lon: -121.5 })[1]).toEqual(route[0]);
    expect(towardTank(route, { lat: 44.101, lon: -121.5 })[1]).toEqual(route[1]);
  });
  it('calls a steady drop downhill and finds a real rise', () => {
    const down = analyzeProfile([0, 1, 2, 3].map((i) => ({ d: i * 20, ele: 100 - i * 4 })));
    expect(down.verdict).toBe('downhill'); expect(down.dropM).toBe(12); expect(down.climbM).toBe(0);
    const up = analyzeProfile([{ d: 0, ele: 100 }, { d: 20, ele: 96 }, { d: 40, ele: 101 }, { d: 60, ele: 92 }]);
    expect(up.verdict).toBe('climbs'); expect(up.climbM).toBeCloseTo(5, 5); expect(up.worst?.gainM).toBeCloseTo(5, 5);
  });
  it('ignores ground noise and calls a level line flat', () => {
    const noisy = analyzeProfile([{ d: 0, ele: 100 }, { d: 20, ele: 100.8 }, { d: 40, ele: 100 }, { d: 60, ele: 99.5 }]);
    expect(noisy.climbM).toBe(0); expect(noisy.verdict).toBe('flat');
  });
});
