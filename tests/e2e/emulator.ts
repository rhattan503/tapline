// Helpers for the tests that need the Firebase emulators: seed records, read what reached the server,
// and sign in the way a person does, with the emailed link. Only ever talks to 127.0.0.1.
import { expect, type Page } from '@playwright/test';

const PROJECT = 'demo-tapline';
const DOCS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const AUTH = { Authorization: 'Bearer owner' }; // the emulator's way of skipping the security rules, for seeding only

type Json = string | number | boolean | Json[] | { [k: string]: Json };
function value(v: Json): Record<string, unknown> {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
}
function plain(v: any): unknown {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(plain);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)]));
  return null;
}

export async function reset(): Promise<void> {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}

export async function put(path: string, data: Record<string, Json>): Promise<void> {
  const res = await fetch(`${DOCS}/${path}`, {
    method: 'PATCH', headers: { ...AUTH, 'content-type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, value(v)])) }),
  });
  if (!res.ok) throw new Error(`seeding ${path} failed: ${res.status} ${await res.text()}`); // keel:allow-mem local emulator error text, small
}

export async function list(collection: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${DOCS}/${collection}`, { headers: AUTH });
  const body = (await res.json()) as { documents?: { fields: Record<string, unknown> }[] }; // keel:allow-mem local emulator, a handful of test records
  return (body.documents ?? []).map((d) => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, plain(v)])));
}

/** A small sugarbush: two trees and the tank, and an owner and an operator who may sign in. */
export async function seedSugarbush(): Promise<void> {
  await put('invites/own@example.com', { email: 'own@example.com', role: 'owner' });
  await put('invites/op@example.com', { email: 'op@example.com', role: 'operator' });
  await put('tanks/k1', { id: 'k1', name: 'Driveway tank', lat: 44.1300, lon: -121.5370 });
  await put('trees/t1', { id: 't1', kind: 'tree', name: 'Maple 1', species: 'Bigleaf maple', lat: 44.1310, lon: -121.5380, tapPlan: 'yes', notes: '' });
  await put('trees/t2', { id: 't2', kind: 'tree', name: 'Maple 2', species: 'Bigleaf maple', lat: 44.1315, lon: -121.5390, tapPlan: 'yes', notes: '' });
}

/** Sign in with the emailed link, read from the Auth emulator instead of a mailbox. */
export async function signInAs(page: Page, email: string): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByText(`Check ${email} for the sign-in link`)).toBeVisible();
  const codes = (await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`)).json()) as
    { oobCodes: { email: string; requestType: string; oobLink: string }[] };
  const link = codes.oobCodes.filter((c) => c.email === email && c.requestType === 'EMAIL_SIGNIN').at(-1)?.oobLink;
  expect(link, 'the Auth emulator should hold a sign-in link').toBeTruthy();
  await page.goto(link!); // the emulator sends the browser back to the app with the link's parameters
  await expect(page.getByText(/trees tapped/)).toBeVisible({ timeout: 20_000 });
}
