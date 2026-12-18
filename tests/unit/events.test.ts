import { describe, it, expect } from 'vitest';
import { buildTreeEvent, buildTankEvent, buildFeedbackEvent } from '../../src/domain/events';

const base = { id: 'e1', season: '2027', at: 1000, by: 'sam', role: 'operator' as const };

describe('buildTreeEvent', () => {
  it('maps an action name to the event kind', () => {
    const e = buildTreeEvent({ ...base, treeId: 't1', action: 'tap' });
    expect(e).toEqual({ id: 'e1', treeId: 't1', season: '2027', kind: 'tap', at: 1000, by: 'sam', role: 'operator' });
  });
  it('keeps a trimmed note', () => {
    const e = buildTreeEvent({ ...base, treeId: 't1', action: 'note', note: '  split bark ' });
    expect(e?.note).toBe('split bark');
  });
  it('returns null for an unknown action', () => {
    expect(buildTreeEvent({ ...base, treeId: 't1', action: 'dance' })).toBeNull();
  });
  it('returns null for an expert tapping (experts only note or check)', () => {
    expect(buildTreeEvent({ ...base, role: 'expert', treeId: 't1', action: 'tap' })).toBeNull();
    expect(buildTreeEvent({ ...base, role: 'expert', treeId: 't1', action: 'note' })?.kind).toBe('note');
  });
});

describe('buildTankEvent', () => {
  it('carries gallons on a collect', () => {
    const e = buildTankEvent({ ...base, tankId: 'tank', action: 'collect', gallons: 2.5 });
    expect(e).toMatchObject({ tankId: 'tank', kind: 'collect', gallons: 2.5 });
  });
  it('returns null for an unknown action or an expert', () => {
    expect(buildTankEvent({ ...base, tankId: 'tank', action: 'flow' })).toBeNull();
    expect(buildTankEvent({ ...base, role: 'expert', tankId: 'tank', action: 'check' })).toBeNull();
  });
});

describe('buildFeedbackEvent', () => {
  it('records spot on as a flow event with a match', () => {
    const e = buildFeedbackEvent({ ...base, tankId: 'tank', spotOn: true, flow: 7 });
    expect(e).toMatchObject({ kind: 'flow', flow: 7, forecastMatch: 'spot' });
  });
  it('records not so much as off, and rejects a flow outside 0-10', () => {
    expect(buildFeedbackEvent({ ...base, tankId: 'tank', spotOn: false, flow: 2 })?.forecastMatch).toBe('off');
    expect(buildFeedbackEvent({ ...base, tankId: 'tank', spotOn: true, flow: 11 })).toBeNull();
    expect(buildFeedbackEvent({ ...base, tankId: 'tank', spotOn: true, flow: 3.5 })).toBeNull();
  });
});
