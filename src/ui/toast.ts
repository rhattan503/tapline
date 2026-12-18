// The popup for what just happened: working (with a bar), done, or did not work. Guarantee: pure string output, text escaped,
// the message is read out by the page's live region, and a finished message has a Close button and goes by itself (main.ts).
// Copyright (c) Brass & Ember.
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function renderToast(message: string, busy: boolean, progress?: { label: string; done: number; total: number }): string {
  const bad = /^That did not work|^You need signal|^Still working/.test(message);
  const kind = busy ? 'working' : bad ? 'bad' : 'ok';
  const bar = busy
    ? (progress && progress.total > 0
      ? `<div class="toast-bar"><progress max="${progress.total}" value="${Math.min(progress.done, progress.total)}">${progress.done} of ${progress.total}</progress><small>${esc(progress.label)}: ${Math.min(progress.done, progress.total)} of ${progress.total}</small></div>`
      : '<div class="toast-bar"><progress aria-label="Working">Working</progress></div>')
    : '';
  const close = busy ? '' : '<button type="button" class="toast-close" data-action="dismiss-notice" aria-label="Close this message">×</button>';
  return `<div class="notice toast toast-${kind}" ${busy ? 'data-busy' : 'data-done'}><span class="toast-icon" aria-hidden="true">${busy ? '…' : bad ? '!' : '✓'}</span><div class="toast-text"><p>${esc(message)}</p>${bar}</div>${close}</div>`;
}
