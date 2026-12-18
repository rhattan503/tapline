// Shared emulator setup for the rules and data-layer tests. Guarantee: only ever talks to the local emulator.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import type { Role } from '../../src/domain/types';

export const PROJECT = 'demo-tapline';

export function testEnv(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
}

export const emailOf = (uid: string) => `${uid}@example.com`;

export function dbAs(env: RulesTestEnvironment, uid: string, email = emailOf(uid), verified = true) {
  return env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
}

export async function seedUsers(env: RulesTestEnvironment, users: Record<string, Role>): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const [uid, role] of Object.entries(users)) {
      await setDoc(doc(ctx.firestore(), 'users', uid), { email: emailOf(uid), role, createdAt: 1 });
    }
  });
}
