// Sign-in screen and the words for sign-in failures.
import { describe, expect, it } from 'vitest';
import { renderSignIn, signInProblem } from '../../src/ui/signIn';

describe('renderSignIn', () => {
  it('offers an email link and Google', () => {
    const html = renderSignIn({});
    expect(html).toContain('data-form="sign-in"');
    expect(html).toContain('data-action="google-sign-in"');
    expect(html).toContain('class="g-logo"');
    expect(html).toContain('Sign in with Google</span>');
  });
  it('shows why someone was turned away, escaped', () => {
    expect(renderSignIn({ why: '<x> is not on the list' })).toContain('&lt;x&gt; is not on the list');
  });
  it('asks for the address again when the link was opened on another device', () => {
    expect(renderSignIn({ finishing: true })).toContain('Finish signing in');
    expect(renderSignIn({})).not.toContain('Finish signing in');
  });
  it('carries the maple look: name, tagline, leaf mark, credit line', () => {
    const html = renderSignIn({});
    expect(html).toContain('>Tapline<');
    expect(html).toContain('Big leaf maple sap tracker');
    expect(html).toContain('login-mark');
    expect(html).toContain('Brass &amp; Ember');
  });
  it('hides Google while finishing a link', () => {
    expect(renderSignIn({ finishing: true })).not.toContain('google-sign-in');
  });
});

describe('signInProblem', () => {
  const firebase = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
  it('says a used or old link plainly', () => {
    expect(signInProblem(firebase('auth/invalid-action-code'))).toContain('already used or has expired');
  });
  it('never shows a raw Firebase message', () => {
    expect(signInProblem(firebase('auth/something-new'))).not.toContain('Firebase');
  });
  it('keeps our own words', () => {
    expect(signInProblem(new Error("That email isn't on the list."))).toBe("That email isn't on the list.");
  });
});
