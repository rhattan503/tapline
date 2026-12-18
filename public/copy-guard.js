// © 2026 Robert Hattan, Brass & Ember
// Copy guard (owner, Dec 4): put this first in a new app's page, before the app's own script. On an address that
// isn't Robert's, it tells Ship once (POST https://ship-api.brassandember.com/copy-notice, the owners see it on
// Admin › Health) and shows only the notice below instead of the app. Everywhere else it does nothing.
// No dependencies, no cookies, no storage, nothing about the visitor. How to add it: ship/README.md, Copy notices.
// Guarantee: it never sends from Robert's own addresses or from any address on the never list below, the same list
// as ship/worker/src/platform/copyAllow.ts (ship/copy-guard/copy-guard.test.mjs holds them together).
(function (w, d) {
  'use strict';

  // ---- The three settings for this app ----
  // APP: its name on Ship's list (COPY_APPS in ship/worker/src/platform/copyAllow.ts; add a new app there first).
  var APP = 'tapline';
  // HOSTS: more of Robert's own hostnames this app runs on, beyond his domains and Firebase projects below.
  var HOSTS = ['tapline-8709e.web.app', 'tapline-8709e.firebaseapp.com'];
  // NOTICE: what a copy shows instead of the app.
  var NOTICE = 'This copy isn’t licensed. Brass & Ember Tapline, designed and developed by Robert Hattan';
  // MARK: this app's hidden marker, unique to it (ship/README.md, Copy notices, says how to watch for it).
  var MARK = 'betl-b9855f2cc17b';
  // ---- End of settings ----

  var OWN = ['brassandember.com'];
  var PROJECTS = ['tapline-8709e'];
  var QUIET = [
    'localhost', 'local', 'test', 'example', 'invalid', 'internal', 'intranet', 'corp', 'lan', 'home', 'home.arpa',
    'example.com', 'example.org', 'example.net',
    'ts.net',
    'translate.goog', 'googleusercontent.com', 'bingj.com', 'cdn.ampproject.org',
    'archive.org', 'archive.ph', 'archive.is', 'archive.today', 'archive.li', 'archive.md', 'archive.vn',
    'ngrok.io', 'ngrok.app', 'ngrok-free.app', 'ngrok-free.dev', 'loca.lt', 'trycloudflare.com'
  ];
  var AGENT = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|phantomjs|prerender|puppeteer|playwright|selenium|webdriver|jsdom|node-fetch|undici|axios|curl\/|wget\//i;

  var g = { app: APP, mark: MARK, blocked: false };
  function ends(h, list) {
    for (var i = 0; i < list.length; i++) if (h === list[i] || h.slice(-list[i].length - 1) === '.' + list[i]) return true;
    return false;
  }
  function own(h, extra) {
    if (ends(h, OWN)) return true;
    if ((extra || []).indexOf(h) >= 0) return true;
    var m = /^([a-z0-9-]+)\.(?:web\.app|firebaseapp\.com)$/.exec(h);
    return !!m && PROJECTS.indexOf(m[1].split('--')[0]) >= 0;
  }
  function quiet(h) {
    h = String(h || '').replace(/^\s+|\s+$/g, '').toLowerCase().replace(/\.$/, '');
    if (h === '' || h.indexOf(':') >= 0 || h.charAt(0) === '[' || /^[0-9.]+$/.test(h) || h.indexOf('.') < 0) return true;
    return ends(h, QUIET);
  }
  g.own = own;
  g.quiet = quiet;
  var loc = w.location || {};
  var nav = w.navigator || {};
  var host = String(loc.hostname || '').toLowerCase();
  var before = w.BrassEmberCopyGuard;
  var tag = d.querySelector ? d.querySelector('[data-copy-own]') : null;
  var extra = HOSTS.concat(tag ? String(tag.getAttribute('data-copy-own') || '').split(/\s+/) : []);
  if (!/^https?:$/.test(loc.protocol || '') || nav.webdriver || AGENT.test(String(nav.userAgent || '')) || quiet(host) || own(host, extra)) {
    if (!before) w.BrassEmberCopyGuard = g;
    return;
  }
  g.blocked = true;
  w.BrassEmberCopyGuard = g;
  if (!before || !before.blocked) {
    try { nav.sendBeacon('https://ship-api.brassandember.com/copy-notice', JSON.stringify({ app: APP, origin: host, at: Date.now() })); } catch (e) { /* no beacon here: the notice still shows */ }
  }
  function show() {
    var b = d.body;
    if (!b) return;
    while (b.firstChild) b.removeChild(b.firstChild);
    var p = d.createElement('p');
    p.className = 'copy-notice';
    p.textContent = NOTICE;
    b.appendChild(p);
  }
  if (d.body) show(); else d.addEventListener('DOMContentLoaded', show, { once: true }); // keel:allow-mem — fires once, then goes
})(window, document);
