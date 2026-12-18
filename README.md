# Tapline

Offline-first maple sap tracker for a sugarbush, a Brass & Ember app (tapline.brassandember.com).

- Field tool for the operator and invited experts; owner dashboard and private season reports.
- Plan: `docs/implementation-plan.md`. Design: `docs/design.md`.
- Firebase project: `tapline-8709e` (free Spark plan). The first owner account is created by hand in the Firebase console.
- Status: sign-in, field logging, owner dashboard and admin are built. Not deployed yet; photos and the installable
  app are still to come.
- Tests: `npm test`, `npm run typecheck`, and `npm run test:rules` (Firestore emulator, needs Java and firebase-tools).
- Local run against emulators: `firebase emulators:start --project demo-tapline`, then `npm run dev` with
  `VITE_EMULATOR=1` and a demo `VITE_FIREBASE_CONFIG`.
