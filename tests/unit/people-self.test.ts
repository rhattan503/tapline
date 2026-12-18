import { describe, expect, it } from 'vitest';
import { renderPeopleCard } from '../../src/ui/owner/admin';

const people = { users: [{ uid: 'me', email: 'me@example.com', role: 'owner', disabled: false }], invites: [] };

describe('People: the signed-in owner', () => {
  it('has an Edit button on their own row, and no Turn off', () => {
    const html = renderPeopleCard({ people, selfUid: 'me', formKey: 1 } as never);
    expect(html).toContain('aria-label="Edit your name"');
    expect(html).not.toContain('disable-user');
  });
  it('edits the name only: the role stays and cannot be removed', () => {
    const html = renderPeopleCard({ people, selfUid: 'me', formKey: 1, editing: 'me@example.com' } as never);
    const row = html.slice(html.indexOf('people-edit'));
    expect(row).toContain('name="role" value="owner"');
    expect(row).not.toContain('<select');
    expect(row).not.toContain('Remove access');
  });
  it('keeps the five columns the same width in every row', async () => {
    const css = (await import('node:fs')).readFileSync('src/ui/theme.css', 'utf8');
    const rule = css.split('\n').find((l) => l.startsWith('.people li { display: grid')) ?? '';
    expect(rule).not.toMatch(/\bauto;/); // an auto column is sized per row, so rows would not line up
  });
});
