// Sign-in and session role. Guarantee: a session is only reported for an account with an enabled users/{uid}
// document, whose role came from an invite; anyone else is signed out with a plain reason. A signed-in user
// stays signed in offline. Copyright (c) Brass & Ember.
import {
  GoogleAuthProvider, isSignInWithEmailLink, onAuthStateChanged, sendSignInLinkToEmail, signInWithEmailLink,
  signInWithPopup, signOut, type Auth, type User, type UserCredential,
} from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { Role } from '../domain/types';

export interface Session { uid: string; email: string; role: Role; name?: string; photo?: string }

/** The name and picture the sign-in provider gave (Google does; an emailed link does not). Only an https picture is kept. */
export function whoIs(user: Pick<User, 'displayName' | 'photoURL'>): { name?: string; photo?: string } {
  const name = user.displayName?.trim();
  const photo = user.photoURL && /^https:\/\//.test(user.photoURL) ? user.photoURL : undefined;
  return { ...(name ? { name } : {}), ...(photo ? { photo } : {}) };
}
export interface SessionDeps {
  auth: Auth; db: Firestore;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  continueUrl: string; // where the emailed link comes back to
}

const EMAIL_KEY = 'tapline.signInEmail';
export const NOT_INVITED = "That email isn't on the list. Ask the owner to invite you.";
export const INVITE_USED = 'That invite has already been used. Ask the owner to invite you again.';
export const TURNED_OFF = 'Your access has been turned off. Ask the owner.';
const NO_ACCESS = "Tapline couldn't check your access. Sign in again when you have signal.";

export class SignInRefused extends Error {}

const clean = (email: string): string => email.trim().toLowerCase();

export function createSession(d: SessionDeps) {
  const userRef = (uid: string) => doc(d.db, 'users', uid);
  const pending = new Map<string, Promise<Session>>();
  let refusal: string | undefined;

  async function refuse(message: string): Promise<never> {
    refusal = message;
    await signOut(d.auth);
    throw new SignInRefused(message);
  }

  /** The user's profile, created from their invite on first sign-in. */
  async function readProfile(user: User): Promise<Session> {
    const email = clean(user.email ?? '');
    const found = await getDoc(userRef(user.uid));
    let data = found.data();
    if (!data) {
      const invite = email ? await getDoc(doc(d.db, 'invites', email)) : undefined;
      if (!invite?.exists() || !user.emailVerified) return refuse(NOT_INVITED);
      data = { email, role: invite.data().role, createdAt: Date.now() };
      const spend = writeBatch(d.db);
      spend.set(userRef(user.uid), data);
      spend.update(doc(d.db, 'invites', email), { uid: user.uid });
      try { await spend.commit(); } catch (e) {
        // A refusal here means the invite was already spent (or taken back): say so, instead of blaming the signal.
        if ((e as { code?: string }).code === 'permission-denied') return refuse(INVITE_USED);
        throw e;
      }
    }
    if (data.disabled === true) return refuse(TURNED_OFF);
    return { uid: user.uid, email, role: data.role as Role, ...whoIs(user) };
  }

  // The sign-in call and the session listener both ask at once; only one may create the profile.
  function profile(user: User): Promise<Session> {
    let p = pending.get(user.uid);
    if (!p) {
      p = readProfile(user).finally(() => pending.delete(user.uid));
      pending.set(user.uid, p);
    }
    return p;
  }

  async function finish(signIn: () => Promise<UserCredential>): Promise<Session> {
    refusal = undefined;
    const { user } = await signIn();
    const s = await profile(user);
    // Not awaited: the audit entry queues offline and must not hold up sign-in.
    const entry = doc(collection(d.db, 'auditLog'));
    setDoc(entry, { id: entry.id, at: Date.now(), serverAt: serverTimestamp(), by: s.uid, role: s.role, action: 'sign-in' })
      .catch(() => console.warn('sign-in was not recorded in the audit log'));
    return s;
  }

  return {
    async sendSignInLink(email: string): Promise<void> {
      const to = clean(email);
      await sendSignInLinkToEmail(d.auth, to, { url: d.continueUrl, handleCodeInApp: true });
      d.storage.setItem(EMAIL_KEY, to);
    },

    isSignInLink: (url: string): boolean => isSignInWithEmailLink(d.auth, url),

    /** `email` is only needed when the link is opened somewhere other than where it was asked for. */
    async completeSignIn(url: string, email?: string): Promise<Session> {
      const who = clean(email ?? d.storage.getItem(EMAIL_KEY) ?? '');
      if (!who) throw new Error('To finish signing in, type your email address again.');
      const s = await finish(() => signInWithEmailLink(d.auth, who, url));
      d.storage.removeItem(EMAIL_KEY);
      return s;
    },

    signInWithGoogle(popup: () => Promise<UserCredential> = () => signInWithPopup(d.auth, new GoogleAuthProvider())): Promise<Session> {
      return finish(popup);
    },

    onSession(cb: (s: Session | null, why?: string) => void): () => void {
      let stopProfile: (() => void) | undefined;
      const stopAuth = onAuthStateChanged(d.auth, (user) => {
        stopProfile?.();
        stopProfile = undefined;
        if (!user) return cb(null, refusal);
        const drop = (why: string) => void refuse(why).catch(() => {});
        // includeMetadataChanges: the server confirming our own profile write changes only the metadata, and the
        // SDK sends no snapshot for that unless asked. Without it the session below would never start.
        stopProfile = onSnapshot(userRef(user.uid), { includeMetadataChanges: true }, (snap) => {
          const data = snap.data();
          if (!data) {
            // Signed in but no profile yet. Wait for the server's word before creating or refusing.
            if (!snap.metadata.fromCache) profile(user).catch((e) => { if (!(e instanceof SignInRefused)) drop(NO_ACCESS); });
            return;
          }
          // Online, a profile this phone has just written is not on the server yet; the screens must not ask the
          // server for records until it is, or the first read is refused and stays refused. The snapshot that
          // confirms the write follows. Offline (served from the saved copy) nothing can be confirmed: start from it.
          if (snap.metadata.hasPendingWrites && !snap.metadata.fromCache) return;
          if (data.disabled === true) return drop(TURNED_OFF);
          cb({ uid: user.uid, email: clean(user.email ?? ''), role: data.role as Role, ...whoIs(user) });
        }, () => drop(NO_ACCESS));
      });
      return () => { stopProfile?.(); stopAuth(); };
    },

    signOut: (): Promise<void> => { refusal = undefined; return signOut(d.auth); },
  };
}

export type SessionApi = ReturnType<typeof createSession>;
