# Owner dashboard Tidy (planned, built later)

Owner's request, Dec 17: a Tidy cleanup on the Owner dashboard like his other apps. Research first, build later.
Coming soon: the Ship list is the owner's alone and Claude's `ship propose` is blocked from the cloud, so this note holds the plan until it is added there.

## Where cleanup could be done (from the data model and rules)
| Data | Finder | Safe action |
| --- | --- | --- |
| `trees` | Same name or within a few metres of another site (repeat Gaia imports); species marked "no" never tapped; sites with no coordinates | Show pairs; owner merges or removes one. Owner only deletes, as the rules already say. |
| `treeEvents`, `tankEvents` | Events for a tree or tank that was removed; a tap logged twice within a minute; gallons of 0 or far above the tank's size | Flag only. Events are the season's record: never delete, mark "ignore" instead. |
| `photos` | Photos no event or tree points to; very large originals | List with size; owner removes. Storage stays inside the free plan. |
| `weather` | Daily snapshots older than a season; days with no use in the calendar | Archive to the season report, then drop. |
| `invites`, `users` | Invites for people who never signed in after 30 days; disabled users | Owner removes the invite; users are only disabled, never deleted. |
| `auditLog` | None. Append-only, kept for SOC 2. | Never touched. |

## Rules for the build
- Every finder is read-only until the owner confirms each change (a confirmation box, as with every deletion).
- Each run and each change is written to `auditLog`; nothing here holds a name, email or coordinates in a label.
- Free plan: finders read from summary data already loaded on the dashboard where possible, and cap reads per run.
- Rules change only with their test.

## Done when
Tapline meets WCAG 2.2 AA (the manual passes still owed: keyboard, VoiceOver on the iPhone, 200% zoom, the map by keyboard) and the SOC 2 controls in `docs/security-controls.md` and `docs/compliance.md` are met after everything is built. No SOC 2 claim or logo until an auditor's report exists.
