// Map photo tiles. Guarantee: pure maths and fixed layer definitions; no I/O. Says which tiles cover a box at which
// zooms, so the offline copy and its size estimate come from the same list the map itself would ask for. Copyright (c) Brass & Ember.
export interface MapLayer {
  id: 'street' | 'topo' | 'satellite';
  label: string;
  /** Leaflet template; ArcGIS tile servers put y before x. */
  url: string;
  /** Finest zoom the server has photos for; the map stretches them past it, up to maxZoom. */
  nativeZoom: number;
  maxZoom: number;
  attribution: string;
  /** Zoom range saved by "Save map for offline", or none when the server forbids bulk saving. */
  offline?: { from: number; to: number; avgBytes: number };
}

// Oregon Statewide Imagery Program 2022 (one-foot photos, public, free, no key) and USGS The National Map (public domain).
// Both answer cross-origin requests, so their tiles can be saved as real copies. OpenStreetMap's tile servers forbid
// bulk downloading, so Street is online only.
export const LAYERS: MapLayer[] = [
  { id: 'street', label: 'Street', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    nativeZoom: 19, maxZoom: 19, attribution: '© OpenStreetMap contributors' },
  { id: 'topo', label: 'Topo', url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
    nativeZoom: 16, maxZoom: 19, attribution: 'Map: USGS The National Map', offline: { from: 13, to: 16, avgBytes: 16_000 } },
  { id: 'satellite', label: 'Satellite', url: 'https://imagery.oregonexplorer.info/arcgis/rest/services/OSIP_2022/OSIP_2022_WM/ImageServer/tile/{z}/{y}/{x}',
    nativeZoom: 19, maxZoom: 21, attribution: 'Aerial photos: Oregon Statewide Imagery Program, 2022', offline: { from: 14, to: 19, avgBytes: 11_000 } }
];
/** Satellite is the default: in the woods the photo is what shows which tree is which. */
export const layerById = (id: string | null | undefined): MapLayer => LAYERS.find((l) => l.id === id) ?? LAYERS[2]!;
export const LAYER_KEY = 'tapline.layer';

export interface Box { south: number; west: number; north: number; east: number }
const rad = (d: number): number => (d * Math.PI) / 180;

/** Tile column and row holding a point at a zoom (Web Mercator, row 0 at the top). */
export function tileXY(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2) * n);
  const max = n - 1;
  return { x: Math.max(0, Math.min(max, x)), y: Math.max(0, Math.min(max, y)) };
}

/** The box around some points, grown by marginM metres on every side. */
export function boxAround(points: { lat: number; lon: number }[], marginM: number): Box | null {
  if (!points.length) return null;
  const lats = points.map((p) => p.lat), lons = points.map((p) => p.lon);
  const south = Math.min(...lats), north = Math.max(...lats), west = Math.min(...lons), east = Math.max(...lons);
  const dLat = marginM / 111_320;
  const dLon = marginM / (111_320 * Math.cos(rad((south + north) / 2)));
  return { south: south - dLat, north: north + dLat, west: west - dLon, east: east + dLon };
}

export const tileUrl = (l: MapLayer, z: number, x: number, y: number): string =>
  l.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** Every tile of one layer that covers the box over its offline zoom range. Empty when the layer can't be saved. */
export function offlineTiles(l: MapLayer, box: Box): string[] {
  if (!l.offline) return [];
  const out: string[] = [];
  for (let z = l.offline.from; z <= l.offline.to; z++) {
    const a = tileXY(box.north, box.west, z), b = tileXY(box.south, box.east, z);
    for (let y = a.y; y <= b.y; y++) for (let x = a.x; x <= b.x; x++) out.push(tileUrl(l, z, x, y));
  }
  return out;
}

/** Tiles and the size they will take, for the chosen layers, so the person sees "about 4 MB" before saving. */
export function offlinePlan(box: Box | null, ids: MapLayer['id'][]): { urls: string[]; bytes: number } {
  if (!box) return { urls: [], bytes: 0 };
  let bytes = 0;
  const urls: string[] = [];
  for (const l of LAYERS.filter((x) => ids.includes(x.id) && x.offline)) {
    const t = offlineTiles(l, box);
    urls.push(...t);
    bytes += t.length * l.offline!.avgBytes;
  }
  return { urls, bytes };
}

export function megabytes(bytes: number): string {
  const mb = bytes / 1_048_576;
  return mb < 0.95 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}
