// The install banner and menu item's wiring. Guarantee: the banner lives outside the app's own markup so a repaint never
// removes it, shows only while someone is signed in, hides while a batch bar or a full-screen map needs the room, and
// Not now is remembered for 30 days; the account menu's Install item stays available until the app is installed.
// Copyright (c) Brass & Ember.
import { IOS_STEPS, installMode, isIosSafari, menuInstallMode, renderInstallBanner, type InstallEnv } from './domain/install';

const KEY = 'tapline-install-dismissed';
interface PromptEvent extends Event { prompt(): Promise<void> }

export interface Install {
  setSignedIn(on: boolean): void;
  /** Whether the account menu should offer Install. */
  available(): boolean;
  /** Runs the install; returns words to show when the browser needs the person to do the steps. */
  run(): string | undefined;
  /** Call after each repaint: the banner steps aside for a batch bar or a full-screen map. */
  repainted(app: HTMLElement): void;
  /** The banner's own buttons. */
  click(target: Element): void;
}

export function setupInstall(): Install {
  let deferred: PromptEvent | undefined;
  let signedIn = false;
  let covered = false;
  const host = document.createElement('div');
  document.body.append(host);
  const read = (): number | undefined => { try { const n = Number(localStorage.getItem(KEY)); return n > 0 ? n : undefined; } catch { return undefined; } };
  const env = (): InstallEnv => {
    const nav = navigator as Navigator & { standalone?: boolean };
    return {
      standalone: matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
      hasPrompt: !!deferred, iosSafari: isIosSafari(navigator.userAgent, navigator.maxTouchPoints), dismissedAt: read(), now: Date.now(),
    };
  };
  const show = (): void => {
    const mode = signedIn && !covered ? installMode(env()) : undefined;
    const html = mode ? renderInstallBanner(mode) : '';
    if (host.innerHTML !== html) host.innerHTML = html; // an unchanged banner is left alone, so focus inside it stays put
    document.body.classList.toggle('has-install', !!mode);
  };
  // keel:allow-mem these two live as long as the page does; setupInstall runs once
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; show(); });
  addEventListener('appinstalled', () => { deferred = undefined; show(); });
  const prompt = (): void => {
    if (!deferred) return;
    const p = deferred;
    deferred = undefined; // a prompt can be used once
    void p.prompt().catch(() => undefined).finally(show);
  };
  return {
    setSignedIn(on) { signedIn = on; show(); },
    available: () => signedIn && !!menuInstallMode(env()),
    run() {
      if (deferred) { prompt(); return undefined; }
      return menuInstallMode(env()) === 'ios' ? IOS_STEPS : undefined;
    },
    repainted(app) {
      const now = !!app.querySelector('.batch-bar, .map-wrap.is-full');
      if (now !== covered) { covered = now; show(); }
    },
    click(target) {
      const what = target.closest<HTMLElement>('[data-install]')?.dataset.install;
      if (what === 'go') prompt();
      else if (what === 'no') {
        try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode: it asks again next visit */ }
        show();
        document.querySelector<HTMLElement>('.tabs a, .tabs button')?.focus(); // the banner had focus; put it somewhere real
      }
    },
  };
}
