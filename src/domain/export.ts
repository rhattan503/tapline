// Export all data. Guarantee: pure; every record of every kind goes out in both JSON and CSV (photos in full in the JSON), and no CSV cell can
// run as a spreadsheet formula. Copyright (c) Brass & Ember.
import type { Line, Tank, TankEvent, Tree, TreeEvent } from './types';
import type { DayForecast } from './outlook';
import { dataUrlBytes } from './photo';

export interface AuditEntry { id: string; at: number; by: string; role: string; action: string; target?: string }
/** A stored photo. `data` is the whole JPEG as a data URL. */
export interface PhotoRecord { id: string; at: number; serverAt?: number; by: string; role: string; data: string }
/** A photo without its picture: what the CSV and a paged export keep. */
export type PhotoSummary = Omit<PhotoRecord, 'data'> & { bytes: number };
export interface ExportInput {
  exportedAt: number;
  trees: Tree[]; lines: Line[]; tanks: Tank[];
  treeEvents: TreeEvent[]; tankEvents: TankEvent[];
  weatherDays: DayForecast[]; auditLog: AuditEntry[]; photos: PhotoRecord[];
}
export interface ExportResult { json: string; csv: Record<string, string> }

const COLUMNS: Record<string, string[]> = {
  trees: ['id', 'kind', 'name', 'species', 'lat', 'lon', 'eleM', 'tapPlan', 'lineId', 'notes', 'belowTank'],
  lines: ['id', 'name', 'tankId', 'route'],
  tanks: ['id', 'name', 'lat', 'lon', 'eleM'],
  treeEvents: ['id', 'treeId', 'season', 'kind', 'at', 'serverAt', 'by', 'role', 'brix', 'sapGal', 'holes', 'heightIn', 'system', 'note', 'photoIds'],
  tankEvents: ['id', 'tankId', 'lineId', 'season', 'kind', 'at', 'serverAt', 'by', 'role', 'gallons', 'brix', 'syrup', 'flow', 'forecastMatch', 'note', 'photoIds'],
  weatherDays: ['date', 'lowF', 'highF', 'precipPct'],
  auditLog: ['id', 'at', 'by', 'role', 'action', 'target'],
  photos: ['id', 'at', 'serverAt', 'by', 'role', 'bytes'], // the pictures themselves are in the JSON: a spreadsheet cell can't hold one
};

function cell(v: unknown): string {
  if (v === undefined || v === null) return '';
  let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // a leading apostrophe stops Excel and Sheets running it
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(cols: string[], rows: object[]): string {
  const lines = rows.map((r) => cols.map((c) => cell((r as Record<string, unknown>)[c])).join(','));
  return [cols.join(','), ...lines].join('\r\n');
}

/** `summaries`: for a paged export the pictures went out in their own files, so the JSON and CSV list them by size only. */
export function buildExport(i: ExportInput, summaries?: PhotoSummary[]): ExportResult {
  const { exportedAt, ...kinds } = i;
  const json = JSON.stringify({ exportedAt: new Date(exportedAt).toISOString(), ...kinds, ...(summaries ? { photos: summaries } : {}) }, null, 2);
  const csv: Record<string, string> = {};
  const rows: Record<string, object[]> = {
    ...kinds,
    photos: summaries ?? kinds.photos.map(({ data, ...rest }) => ({ ...rest, bytes: dataUrlBytes(data) })),
  };
  for (const [name, cols] of Object.entries(COLUMNS)) csv[name] = toCsv(cols, rows[name]!);
  return { json, csv };
}
