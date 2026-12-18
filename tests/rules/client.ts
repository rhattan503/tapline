// Real Firebase client SDKs pointed at the emulators, one app per caller. Guarantee: never leaves 127.0.0.1.
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator, initializeFirestore, memoryLocalCache, memoryLruGarbageCollector, type Firestore,
} from 'firebase/firestore';
import { emailOf, PROJECT } from './env';

const apps: FirebaseApp[] = [];
let n = 0;

function app(): FirebaseApp {
  const a = initializeApp({ projectId: PROJECT, apiKey: 'demo-key', appId: 'demo-app' }, `client-${++n}`);
  apps.push(a);
  return a;
}

// Like the app's offline cache, but in memory: what was read stays readable with the network off.
const cache = () => ({ localCache: memoryLocalCache({ garbageCollector: memoryLruGarbageCollector() }) });

export function clientAs(uid: string, email = emailOf(uid)): Firestore {
  const db = initializeFirestore(app(), cache());
  connectFirestoreEmulator(db, '127.0.0.1', 8080, { mockUserToken: { sub: uid, email, email_verified: true } });
  return db;
}

export function signedOutClient(): { auth: Auth; db: Firestore } {
  const a = app();
  const auth = initializeAuth(a, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = initializeFirestore(a, cache());
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { auth, db };
}

export async function closeClients(): Promise<void> {
  await Promise.all(apps.splice(0).map((a) => deleteApp(a)));
}

export async function until<T>(read: () => T | undefined | false, ms = 8000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = read();
    if (v !== undefined && v !== false) return v;
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 20));
  }
}
