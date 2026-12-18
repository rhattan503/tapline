// Install prompt rules. Guarantee: pure; the banner shows only when the app is not already installed, only when this
// browser can install it (or is iPhone Safari, which needs the Share-sheet steps), and not for 30 days after it is
// dismissed. Copyright (c) Brass & Ember.
export const DISMISS_DAYS = 30;
export type InstallMode = 'prompt' | 'ios';

export interface InstallEnv {
  standalone: boolean; // already running as an installed app
  hasPrompt: boolean; // the browser handed over its install prompt (Chrome, Edge, Android)
  iosSafari: boolean;
  dismissedAt?: number; // ms
  now: number;
}

export function installMode(e: InstallEnv): InstallMode | undefined {
  if (e.standalone) return undefined;
  if (e.dismissedAt !== undefined && Number.isFinite(e.dismissedAt) && e.now - e.dismissedAt < DISMISS_DAYS * 86_400_000) return undefined;
  if (e.hasPrompt) return 'prompt';
  return e.iosSafari ? 'ios' : undefined;
}

/** iPadOS 13 and later says it is a Mac; touch points tell them apart. */
export function isIosSafari(ua: string, touchPoints = 0): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

/** The account menu's Install item: same rules, but a dismissed banner does not hide it. */
export const menuInstallMode = (e: InstallEnv): InstallMode | undefined => installMode({ ...e, dismissedAt: undefined });

export const IOS_STEPS = 'Tap the Share button in Safari, then Add to Home Screen.';

export function renderInstallBanner(mode: InstallMode): string {
  const how = mode === 'ios' ? IOS_STEPS : 'Opens full screen and works with no signal.';
  const go = mode === 'prompt' ? '<button type="button" class="btn" data-install="go">Install</button>' : '';
  return `<div class="install" role="region" aria-label="Install Tapline"><img class="install-logo" src="/icons/icon-192.png" alt="" width="48" height="48"><p><b>Install Tapline.</b> ${how}</p>`
    + `${go}<button type="button" class="btn btn-quiet" data-install="no">Not now</button></div>`;
}
