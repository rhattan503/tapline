// Tests for the monthly export reminder and the Export all data card (pure).
import { describe, expect, it } from 'vitest';
import { exportDue, renderExportCard } from '../../src/ui/owner/exportCard';

const DAY = 86_400_000;
describe('exportDue', () => {
  it('is due when there has never been an export', () => expect(exportDue(undefined, 5 * DAY)).toBe(true));
  it('is not due 29 days after the last export', () => expect(exportDue(0, 29 * DAY)).toBe(false));
  it('is due 30 days after the last export', () => expect(exportDue(0, 30 * DAY)).toBe(true));
});
describe('renderExportCard', () => {
  it('says in words when the last export was and offers the button', () => {
    const html = renderExportCard(Date.UTC(2027, 0, 5, 20), Date.UTC(2027, 0, 10, 20));
    expect(html).toContain('data-action="export-all"');
    expect(html).toContain('Last saved 2027-01-05');
    expect(html).not.toContain('Time to save');
  });
  it('offers the anonymous research files as a separate button', () => {
    expect(renderExportCard(undefined, 1)).toContain('data-form="research-files"');
  });
  it('asks for a fresh copy when one is due', () => {
    expect(renderExportCard(undefined, Date.UTC(2027, 0, 10))).toContain('Time to save a copy');
  });
});
