# Current state

Tapline: offline-first maple sap tracker for the sugarbush (Brass & Ember, tapline.brassandember.com).
Plan: `docs/implementation-plan.md` (rev 4, 15 tasks). Design: `docs/design.md`. Controls: `docs/security-controls.md`.

- Built: all 15 tasks in code. Photos (Task 8) keep a shrunk JPEG as text in `photos/{id}`, attach to tree entries and
  go into Export all data. The app is a PWA (Task 14): the shell opens again with no signal. Emulator tests (rules and e2e) pass. Left:
  review and ship, then deploy and field-test on real phones.
- Live at tapline.brassandember.com (the old tapline-8709e.web.app address sends people there once their unsent logs are saved). Firebase project `tapline-8709e`, free Spark plan: Hosting, Firestore, Google sign-in.
- Layout: `src/domain` rules of the sugarbush, `src/ui` screens (strings), `src/auth` and `src/data` Firebase,
  `src/app/controller.ts` behavior, `src/main.ts` the only page wiring.
- Access: `firestore.rules` is the guard. Invite, then first sign-in creates `users/{uid}`. Disabling sets
  `users/{uid}.disabled` and deletes the invite. The first owner is made by hand in the console.
- `npm run test:rules` needs the emulator and is not part of `keel check` or CI.
