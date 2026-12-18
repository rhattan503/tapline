import { describe, expect, it } from 'vitest';
import { canonicalUrl } from '../../src/app/canonical';

const at = (hostname: string, pathname = '/', search = '', hash = ''): Parameters<typeof canonicalUrl>[0] => ({ hostname, pathname, search, hash });
describe('one address', () => {
  it('sends Firebase default addresses to the custom domain, keeping the place in the app', () => {
    expect(canonicalUrl(at('tapline-8709e.web.app', '/', '', '#/calc'))).toBe('https://tapline.brassandember.com/#/calc');
    expect(canonicalUrl(at('TAPLINE-8709E.FIREBASEAPP.COM', '/x', '?a=1'))).toBe('https://tapline.brassandember.com/x?a=1');
  });
  it('leaves the custom domain, localhost and look-alikes alone', () => {
    for (const h of ['tapline.brassandember.com', 'localhost', '127.0.0.1', 'tapline-8709e.web.app.evil.test', 'other.web.app']) expect(canonicalUrl(at(h))).toBeNull();
  });
});
