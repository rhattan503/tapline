# Tapline security controls

Tapline is built to line up with the SOC 2 trust criteria. It is **not** audited and carries no SOC 2 badge or
claim. Brass & Ember has no SOC 2 report; a real audit is a separate decision for the owner. This register is the
evidence an audit would start from.

Hosting runs on Google Firebase (Hosting, Authentication, Firestore), which Google covers with its own SOC 2
reports. Google's reports cover Google's side: the data centers, the platform and its staff. They do not cover
how Tapline is configured, who has access, or what we do when something goes wrong. Those rows are ours.

Status: **In place** means it is in this repo today. **Task N** means the plan builds it there, and the row
stays here so nothing is forgotten.

| Control | What it protects | Where it lives | Evidence | Status |
|---|---|---|---|---|
| Roles: owner, operator, expert | Who can read and write what | `firestore.rules`, `src/domain/events.ts` | `npm run test:rules` (run by hand, not in CI) | Built; live once rules are deployed |
| Experts create only the kinds they need (note, problem, measure, check) | An expert can't change tap plans or users | `firestore.rules` | Rules test per role and kind | Built; live once rules are deployed |
| Invite-only sign-in, owner approves each person | No stranger gets in | `firestore.rules`, `src/auth/session.ts`, owner admin | Owner user list, `auditLog`, rules tests | Built; live once rules are deployed |
| Append-only event logs, idempotent by client id | Field data can't be edited or doubled after the fact | `src/data/store.ts`, `firestore.rules` | Rules tests, `tests/unit` store tests | Built; live once rules are deployed |
| Security headers: CSP, HSTS, no sniffing, no referrer, limited Permissions-Policy | Script injection, downgrade, leaks | `firebase.json` | `tests/unit/headers.test.ts` | In place |
| Output escaping on every screen | Stored script injection from notes and names | `src/ui/**` | Escaping tests in each view test | In place |
| Spreadsheet-safe export | A tree name can't run as a formula when the owner opens the CSV | `src/domain/export.ts` | `tests/unit/export.test.ts` | In place |
| Change management: every change reviewed before main | Unreviewed code in production | Keel review, keel-ship, branch protection | Review attestation on each pull request | In place |
| Vulnerabilities: dependency audit | Known-bad packages | `npm audit`, run by hand | No scheduled job runs in this repo | Not automated |
| Monitoring: `auditLog` of sign-ins, invites, imports and user changes | Spotting misuse after the fact | Firestore `auditLog`, owner admin | Entries are in the export; the app has no screen for them | Built; live once rules are deployed |
| Access review at season start | Old accounts left open | Owner admin user list | Owner checks the list each season and keeps a note; the app doesn't record it | Manual |
| Off-boarding the day someone leaves | A former helper keeps access | Owner admin, disable user. It blocks the server at once; a copy already on their phone stays until they sign out | `auditLog` entry, rules tests | Built; live once rules are deployed |
| Availability and recovery: data kept across seasons, owner Export all data | Losing the season. Automatic Firestore backups need a paid plan, so the export is our backup. Photos are in the JSON in full; the spreadsheet files list them by size only | `src/domain/export.ts`, `src/ui/owner/exportCard.ts` | `tests/unit/export.test.ts`, controller tests; monthly reminder on the dashboard | In place |
| Offline-first with a local copy on each phone | Field work when signal drops | `persistentLocalCache`, `vite-plugin-pwa` service worker | `tests/e2e/shell.spec.ts` (app opens again with no signal; run, passes); `tests/e2e/offline.spec.ts` (signed-in log, reload, reconnect; runs on the emulators, passes) | Shell and field flow proven on the emulators; real-phone test pending |
| Photos: JPEG text only, at most 700 KB, added once and never changed | A stored photo can't carry script, fill the free database, or be swapped | `firestore.rules` (`photos`), `src/domain/photo.ts`, `src/data/photos.ts` | `tests/unit/photos.test.ts`, `tests/e2e/photo-shrink.spec.ts` (run, passes); `tests/rules/photos.test.ts` (needs the emulators, not yet run) | Built; live once rules are deployed |
| Page, service worker and manifest are never served stale | A fixed bug or rule change reaches phones on the next open | `firebase.json` (`Cache-Control: no-cache`) | `tests/unit/headers.test.ts` | In place |
| No secrets in source | Leaked keys | Keel secret gate, gitignored env files | `keel check` | In place |
| Free plan only (Firebase Spark) | Surprise bills, forced upgrades | `firebase.json`, no Functions or Storage | Repo review | In place |
| Incident response | Slow or unclear reaction | `docs/incident-response.md` | Steps, owner, and a yearly walk-through | In place |

## Monthly and seasonal routines

- **Monthly:** the dashboard asks the owner to save a copy (Export all data). Keep the file somewhere only the
  owner can reach.
- **Season start:** review the user list, remove anyone who no longer needs access, and confirm each expert
  invite is still wanted.
- **When someone leaves:** disable the account the same day.

## What this is not

No claim of SOC 2 compliance, no badge, and no wording that implies an audit. Text may say Tapline is hosted
on SOC 2 Type II-audited infrastructure (Google Cloud). Nothing more until an audit report exists.
