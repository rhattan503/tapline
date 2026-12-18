// Browser side of the terrain model: loads free elevation tiles, answers "how high is the ground here" and draws slope shading.
// Guarantee: reads only the public elevation tiles; keeps a few decoded tiles in memory, never more than MAX; sends nothing about the sugarbush
// except the tile numbers the map would ask for anyway. Needs signal. Copyright (c) Brass & Ember.
import * as L from 'leaflet';
import { TERRAIN_ZOOM, TILE, bilinear, decodeTerrarium, metresPerPixel, shadeTile, slopeDegrees, terrainUrl, tilePixel } from '../domain/terrain';

const MAX = 48;
const cache = new Map<string, Promise<Float32Array | null>>();

function fetchTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = TILE;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) { resolve(null); return; }
        g.drawImage(img, 0, 0);
        resolve(decodeTerrarium(g.getImageData(0, 0, TILE, TILE).data));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = terrainUrl(z, x, y);
  });
}
export function loadTerrain(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = fetchTile(z, x, y);
  cache.set(key, p);
  // A failed load is not kept, so the next try asks again.
  void p.then((v) => { if (!v) cache.delete(key); });
  while (cache.size > MAX) cache.delete(cache.keys().next().value as string);
  return p;
}

/** Ground height in metres at each point, or null when the elevation tiles could not be loaded (no signal). */
export async function heightsAt(points: { lat: number; lon: number }[]): Promise<number[] | null> {
  const out: number[] = [];
  for (const p of points) {
    const t = tilePixel(p.lat, p.lon, TERRAIN_ZOOM);
    const h = await loadTerrain(TERRAIN_ZOOM, t.x, t.y);
    if (!h) return null;
    out.push(bilinear(h, t.px, t.py));
  }
  return out;
}

/** A Leaflet layer that paints the steepness of the ground in coloured bands. */
export function slopeLayer(): L.GridLayer {
  const Layer = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
      const tile = document.createElement('canvas');
      tile.width = tile.height = TILE;
      const zt = Math.min(coords.z, TERRAIN_ZOOM), scale = 2 ** (coords.z - zt);
      const tx = Math.floor(coords.x / scale), ty = Math.floor(coords.y / scale);
      void loadTerrain(zt, tx, ty).then((h) => {
        if (!h) { done(undefined, tile); return; }
        const n = 2 ** coords.z;
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (coords.y + 0.5)) / n))) * 180) / Math.PI;
        const shade = shadeTile(slopeDegrees(h, metresPerPixel(lat, zt)));
        const src = document.createElement('canvas'); src.width = src.height = TILE;
        src.getContext('2d')!.putImageData(new ImageData(shade, TILE, TILE), 0, 0);
        const g = tile.getContext('2d')!;
        g.imageSmoothingEnabled = true;
        const sw = TILE / scale;
        g.drawImage(src, (coords.x - tx * scale) * sw, (coords.y - ty * scale) * sw, sw, sw, 0, 0, TILE, TILE);
        done(undefined, tile);
      });
      return tile;
    },
  });
  return new (Layer as unknown as new (o: L.GridLayerOptions) => L.GridLayer)({ opacity: 0.55, maxZoom: 21, tileSize: TILE, attribution: 'Slope: Mapzen terrain tiles (USGS 3DEP, SRTM and others)' });
}
