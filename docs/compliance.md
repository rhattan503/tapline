# Compliance status: WCAG 2.2 and SOC 2

Updated 2026-12-16. Badges and logos show only once a status is obtained. None is shown today.

## WCAG 2.2 AA

Status: **self-assessed (2026-12-16). VoiceOver testing pending.** The badge is on the public statement page only (`/accessibility.html`).

Tested by script (`npm run a11y`, exits 1 on any finding):
- axe-core, WCAG 2.0 to 2.2 A/AA tags, over sign-in, finish sign-in, home, trees, map, tree, tank, outlook, metrics, dashboard and season report (the report also as its own page), light and dark, phone and wide. Admin screens are not covered.
- Keyboard-only walk on all of those screens: each control is tagged, and the test lists any that Tab never reaches (2.1.1, 2.1.2, 2.4.7). Proven able to fail with a deliberate trap.
- Zoom: 200% (640 px at 2x) and 400% (320 px) reflow with no horizontal scroll (1.4.4, 1.4.10); text-spacing override with no clipped text (1.4.12).
- The real Leaflet map by keyboard: each tree dot is a named button (Tab, Enter or Space opens it), arrow keys pan, plus zooms, Tab leaves the map, and Enter keeps focus on the chosen dot after the page redraws (proven able to fail on the old code). The 24 px target check does not measure the map's SVG dots.
- 24 px targets, one `main` and one h1 per page, page title, reduced motion (including the map's animation).

Not tested: VoiceOver on iPhone, and touch on real devices.

Public statement: `public/accessibility.html`, linked from the page footer. Contact: tapline@brassandember.com. Level claimed: A and AA of WCAG 2.2, self-assessed; AAA is not a goal.

## SOC 2

Status: **not attested. No logo.** SOC 2 is an auditor's report (AICPA), not a self-declaration. The mark cannot be used before a CPA firm issues a report.

Gap list for a Type I readiness review:
1. Scope: Tapline plus Firebase (Google is SOC 2 audited; inherit their report as a subservice org).
2. Policies: access control, change management (Keel review and ship already give a record), incident response, vendor list, data retention.
3. Evidence: access reviews of the Firebase project and GitHub, MFA on all admin accounts, backup and restore test for Firestore.
4. Monitoring: alerting on auth and rules changes; dependency and secret scanning (Keel nightly covers part).
5. Cost: an auditor and a compliance tool are paid. Not free-tier. Decision needed before starting.

## SOC 2 audit of this repo (2026-12-16)

The control register is `docs/security-controls.md` and incident handling is `docs/incident-response.md`. This audit checked them against the repo and GitHub today.

In place: CSP with `frame-ancestors 'none'`, HSTS, nosniff, referrer and permissions policies; role-based Firestore rules (35 `allow` lines, no `if true`); invite-only sign-in; append-only event logs; `npm audit` shows 0 production vulnerabilities; the repo is private; every change goes through Keel check, review and ship.

Gaps found:
1. **Branch protection is off on `main`** (GitHub returns "Branch not protected"). Keel's gate is the only barrier. Needs a protection rule requiring the review check. Account setting, so it waits for your approval.
2. **Dependency alerts are not enabled** (GitHub vulnerability alerts return 403). Turn on Dependabot alerts.
3. **Rules tests run by hand, not in CI** (`npm run test:rules` needs the emulator on the Air). A CI job would give auditor evidence.
4. **No MFA evidence** for the GitHub, Firebase and Google accounts. Screenshot of each account's 2-step setting is the evidence.
5. **No restore test** recorded for Firestore export (`Save a copy of everything` exists; a dated restore drill does not).
6. **Policies not written:** access review schedule, vendor list, retention. Short docs would do.
7. **Cost:** a Type I report needs a paid CPA firm. Decision for the owner. Until a report exists, no SOC 2 logo.
