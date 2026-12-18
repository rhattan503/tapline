import { describe, it, expect } from 'vitest';
import { resolveAction } from '../../src/app/actions';

describe('resolveAction', () => {
  it('turns navigation buttons into hashes', () => {
    expect(resolveAction('open-tank', {})).toEqual({ kind: 'go', hash: '#/tank' });
    expect(resolveAction('open-map', {})).toEqual({ kind: 'go', hash: '#/map' });
    expect(resolveAction('find-tree', {})).toEqual({ kind: 'go', hash: '#/trees' });
    expect(resolveAction('open-outlook', {})).toEqual({ kind: 'go', hash: '#/outlook' });
  });
  it('turns tree buttons into a log request for that tree', () => {
    expect(resolveAction('tree-tap', { treeId: 'T 1' })).toEqual({ kind: 'log', target: 'tree', treeId: 'T 1', action: 'tap' });
    expect(resolveAction('tree-problem', { treeId: 'a' })).toEqual({ kind: 'log', target: 'tree', treeId: 'a', action: 'problem' });
  });
  it('drops a tree action with no tree', () => {
    expect(resolveAction('tree-tap', {})).toEqual({ kind: 'none' });
  });
  it('turns tank buttons into a tank log request', () => {
    expect(resolveAction('log-collect', {})).toEqual({ kind: 'log', target: 'tank', action: 'collect' });
    expect(resolveAction('log-check', {})).toEqual({ kind: 'log', target: 'tank', action: 'check' });
  });
  it('turns the outlook buttons into feedback', () => {
    expect(resolveAction('flow-spot-on', {})).toEqual({ kind: 'feedback', spotOn: true });
    expect(resolveAction('flow-not-so-much', {})).toEqual({ kind: 'feedback', spotOn: false });
  });
  it('maps the export button to an export action', () => {
    expect(resolveAction('export-all', {})).toEqual({ kind: 'export' });
  });
  it('ignores unknown actions', () => {
    expect(resolveAction('nope', {})).toEqual({ kind: 'none' });
    expect(resolveAction('tree-', { treeId: 'a' })).toEqual({ kind: 'none' });
  });
});
