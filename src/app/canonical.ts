// One address. Guarantee: pure; only Firebase's own default addresses for this app are sent on to tapline.brassandember.com,
// keeping the path, query and hash; every other host (the custom domain, localhost, the test server) is left alone.
// Copyright (c) Brass & Ember.
export const HOME_ORIGIN = 'https://tapline.brassandember.com';
const DEFAULTS = new Set(['tapline-8709e.web.app', 'tapline-8709e.firebaseapp.com']);

export function canonicalUrl(loc: { hostname: string; pathname: string; search: string; hash: string }): string | null {
  return DEFAULTS.has(loc.hostname.toLowerCase()) ? `${HOME_ORIGIN}${loc.pathname}${loc.search}${loc.hash}` : null;
}
