# Tapline incident response

An incident is anything that exposes or loses Tapline data, lets the wrong person in, or takes the app down
when it matters (during a sap run).

## Who
- **Owner and incident lead:** the owner. He decides, and he is the only one who changes users or rules.
- **Operator (the operator):** tells the owner at once if a phone is lost or something looks wrong.
- **Experts:** tell the owner; they have no admin tools.

## First hour
1. **Contain.** Disable the affected account on the owner dashboard (People). If a phone is lost,
   disable that user. This stops the server at once, but records already on that phone stay until it signs out.
   The app won't disable your own account: for that, use the Firebase console. If the
   app itself looks compromised, set Firestore rules to deny all writes (owner only, in the Firebase console)
   and say so to the operator.
2. **Save a copy.** Use Export all data before changing anything else, so there is a record.
3. **Write it down.** One note: what was seen, when, by whom, which accounts and records are involved.
4. **Fix the cause.** Rotate anything that leaked, correct the rule or setting, ship the fix through the
   normal Keel review.
5. **Restore.** Re-enable writes. Check recent events against the exported copy.

## Afterward
- Add a line to `auditLog` and to this repo's lessons (`keel.mjs lesson`) saying what happened and what changed.
- If outside people's data was involved (university experts, the operator), tell them what happened and what was done.
- If the cause was a Google service fault, check the Firebase status page and Google's support channel.

## Practice
Once a year, at season start, walk these steps with a test account: disable it, export, restore.
