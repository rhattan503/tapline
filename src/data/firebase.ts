// Firebase start-up. Guarantee: no keys in source; the web config comes from Hosting (or the build's
// environment) and is remembered, so the app still starts with no signal. Records are cached on the phone.
// Copyright (c) Brass & Ember.
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserPopupRedirectResolver, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, type Auth,
} from 'firebase/auth';
import {
  clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache,
  persistentMultipleTabManager, terminate, waitForPendingWrites, type Firestore,
} from 'firebase/firestore';

const CONFIG_KEY = 'tapline.firebaseConfig';

export async function loadConfig(d: {
  env?: string; fetch: typeof fetch; storage: Pick<Storage, 'getItem' | 'setItem'>;
}): Promise<FirebaseOptions> {
  if (d.env) return JSON.parse(d.env) as FirebaseOptions;
  try {
    const res = await d.fetch('/__/firebase/init.json', { signal: AbortSignal.timeout(8000) });
    const body = res.ok ? ((await res.json()) as FirebaseOptions) : undefined;
    if (body?.apiKey && body.projectId) {
      d.storage.setItem(CONFIG_KEY, JSON.stringify(body));
      return body;
    }
  } catch { /* offline: fall through to the remembered copy */ }
  const saved = d.storage.getItem(CONFIG_KEY);
  if (saved) return JSON.parse(saved) as FirebaseOptions;
  throw new Error("Tapline couldn't load its settings. Open it once where you have signal.");
}

export function initFirebase(config: FirebaseOptions, emulator = false): { auth: Auth; db: Firestore } {
  const app = initializeApp(config);
  const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver });
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { auth, db };
}

/** True once every write saved on this phone has reached the server; false if that takes longer than the limit or fails. */
export async function sentOrWaiting(db: Firestore, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([waitForPendingWrites(db).then(() => true), new Promise<boolean>((r) => { timer = setTimeout(() => r(false), ms); })]);
  } catch { return false; } finally { if (timer) clearTimeout(timer); }
}

/** Remove this phone's copy of the records, after sign-out. The page must reload afterwards. */
export async function clearLocalRecords(db: Firestore): Promise<void> {
  await terminate(db);
  await clearIndexedDbPersistence(db);
}
