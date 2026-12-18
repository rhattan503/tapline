// Sign-in screen. Guarantee: pure string output, everything escaped, failures in plain words.
// Copyright (c) Brass & Ember.
export interface SignInState {
  why?: string; // why the last attempt did not work
  sentTo?: string; // a link is on its way here
  finishing?: boolean; // a link was opened, and the address is needed to finish
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const BY_CODE: Record<string, string> = {
  'auth/invalid-action-code': 'That link was already used or has expired. Send a new one.',
  'auth/expired-action-code': 'That link was already used or has expired. Send a new one.',
  'auth/invalid-email': "That email address doesn't look right. Check it and try again.",
  'auth/network-request-failed': 'No signal. Sign in needs a connection the first time.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups, or use the email link.',
  'auth/quota-exceeded': 'No more sign-in emails can be sent today. Use Google, or try tomorrow.',
};

export function signInProblem(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === 'string') return BY_CODE[code] ?? "Sign-in didn't work. Check your signal and try again.";
  return e instanceof Error ? e.message : "Sign-in didn't work. Try again.";
}

// A big leaf maple leaf (drawn here, nothing borrowed) on a syrup-amber disc, with a drop of sap.
// Google's four-colour "G", as their sign-in branding guidelines ask: on a light button, beside the words "Sign in with Google".
const GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">'
  + '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>'
  + '<path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.3 5.7c4.3-4 6.9-9.9 6.9-17.2z"/>'
  + '<path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/>'
  + '<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.9 2.3-8.6 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

const MARK = '<svg class="login-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="48" class="mk-disc"/>'
  + '<path class="mk-leaf" d="M50 14l7 15 13-5-3 16 17-2-9 13 12 8-20 4 2 11-14-5v21h-6V69l-14 5 2-11-20-4 12-8-9-13 17 2-3-16 13 5z"/>'
  + '<path class="mk-drop" d="M50 70c-4 5-6 8-6 11a6 6 0 0012 0c0-3-2-6-6-11z"/></svg>';

export function renderSignIn(s: SignInState): string {
  const why = s.why ? `<p class="flag" id="sign-in-why" role="alert">${esc(s.why)}</p>` : '';
  const sent = s.sentTo
    ? `<p class="notice">Check ${esc(s.sentTo)} for the sign-in link, and open it on this phone.</p>` : '';
  const google = s.finishing ? ''
    : '<p class="login-or"><span>or sign in with</span></p>'
      + '<button type="button" class="btn btn-field login-google" data-action="google-sign-in">' + GOOGLE_G + '<span>Sign in with Google</span></button>';
  return `<section class="sign-in login">${MARK}<h1 class="login-title">Tapline</h1>`
    + '<p class="login-sub">Big leaf maple sap tracker</p>'
    + `<div class="login-card"><h2>${s.finishing ? 'Finish signing in' : 'Sign in'}</h2>`
    + `<p class="login-hint">${s.finishing ? 'Type the email you asked for the link with.' : 'Use the email you were invited with.'}</p>${why}${sent}`
    + `<form data-form="sign-in" novalidate><label>Email<input type="email" name="email" autocomplete="email" inputmode="email"${s.why ? ' aria-invalid="true" aria-describedby="sign-in-why"' : ''}></label>`
    + `<button type="submit" class="btn btn-field login-go">${s.finishing ? 'Finish' : 'Email me a sign-in link'}</button></form>`
    + `${google}</div><p class="login-foot">Tapline · Brass &amp; Ember</p></section>`;
}
