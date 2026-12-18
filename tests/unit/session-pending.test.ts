// First sign-in: the session must not start until the new profile has reached the server.
// Unit test with fake Firebase calls (the real server rules are covered by tests/rules/session.test.ts).
import { describe, expect, it, vi } from 'vitest';

type SnapCb = (snap: { data: () => unknown; metadata: { fromCache: boolean; hasPendingWrites: boolean } }) => void;
const hooks: { snap?: SnapCb; opts?: { includeMetadataChanges?: boolean } } = {};

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  isSignInWithEmailLink: () => false,
  sendSignInLinkToEmail: async () => {},
  signInWithEmailLink: async () => ({}),
  signInWithPopup: async () => ({}),
  signOut: async () => {},
  onAuthStateChanged: (_auth: unknown, cb: (u: unknown) => void) => { cb({ uid: 'u1', email: 'a@b.c', emailVerified: true }); return () => {}; },
}));
vi.mock('firebase/firestore', () => ({
  collection: () => ({}),
  doc: () => ({}),
  getDoc: async () => ({ data: () => undefined, exists: () => false }),
  // Like the real SDK: the second argument may be options; a metadata-only change is only sent when asked for.
  onSnapshot: (_ref: unknown, a: unknown, b?: SnapCb) => { hooks.opts = typeof a === 'function' ? undefined : (a as typeof hooks.opts); hooks.snap = (typeof a === 'function' ? a : b) as SnapCb; return () => {}; },
  serverTimestamp: () => ({}),
  setDoc: async () => {},
}));

import { createSession } from '../../src/auth/session';

const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

describe('onSession on a first sign-in', () => {
  it('waits for the server to confirm the profile before reporting the session', () => {
    const session = createSession({ auth: {} as never, db: {} as never, storage: store, continueUrl: 'http://localhost/' });
    const seen: unknown[] = [];
    session.onSession((s) => seen.push(s));

    // The phone's own just-written profile arrives first, still waiting to be sent.
    hooks.snap!({ data: () => ({ email: 'a@b.c', role: 'owner' }), metadata: { fromCache: false, hasPendingWrites: true } });
    expect(seen, 'no session while the profile write is still pending').toEqual([]);

    // The server confirming the write is a metadata-only change: the SDK sends it only to a listener that asked.
    expect(hooks.opts?.includeMetadataChanges, 'listener must ask for metadata changes or the confirmation never arrives').toBe(true);
    hooks.snap!({ data: () => ({ email: 'a@b.c', role: 'owner' }), metadata: { fromCache: false, hasPendingWrites: false } });
    expect(seen).toEqual([{ uid: 'u1', email: 'a@b.c', role: 'owner' }]);
  });

  it('starts from the saved copy when offline, even with the profile write still queued', () => {
    const session = createSession({ auth: {} as never, db: {} as never, storage: store, continueUrl: 'http://localhost/' });
    const seen: unknown[] = [];
    session.onSession((s) => seen.push(s));
    hooks.snap!({ data: () => ({ email: 'a@b.c', role: 'owner' }), metadata: { fromCache: true, hasPendingWrites: true } });
    expect(seen).toEqual([{ uid: 'u1', email: 'a@b.c', role: 'owner' }]);
  });

  it('still reports a returning user at once, including offline from the saved copy', () => {
    const session = createSession({ auth: {} as never, db: {} as never, storage: store, continueUrl: 'http://localhost/' });
    const seen: unknown[] = [];
    session.onSession((s) => seen.push(s));
    hooks.snap!({ data: () => ({ email: 'a@b.c', role: 'operator' }), metadata: { fromCache: true, hasPendingWrites: false } });
    expect(seen).toEqual([{ uid: 'u1', email: 'a@b.c', role: 'operator' }]);
  });
});
