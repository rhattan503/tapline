# Landing from a cloud session without screen control

The cloud session can't run `keel review` or deploy to Firebase, so the Air does it. A launchd agent on the Air
(`com.brassandember.tapline-land`, installed once by `scripts/install-land-watcher.sh`) checks every 30 seconds for a
`.land-request` file in the repo folder.

1. Session: commit, `keel check`, `git push -u origin <branch>`.
2. Session: write `<branch> <commit sha>` into `.land-request` (the agent lands exactly that commit) (through the connected folder).
3. Air agent: checks the folder is clean and unshared, fast-forwards to the branch, then `npm run land` (review, ship, wait for keel-ship, deploy).
4. Session: reads `.land-status` (`running`, `done` or `failed <exit>`) and `land-auto.log`.

Every Keel gate still runs; the agent only replaces the double-click. It refuses `main`, odd branch names, a dirty folder, and any branch that changes the landing scripts, dependencies, `.keel/`, `.claude/` or workflows (those need a person at the Air). It never overwrites local commits.
`.land-request`, `.land-status` and the log are gitignored, so `land.sh`'s clean-tree check still passes.
A change to `firestore.rules` or `tests/rules` makes `land.sh` run `npm run test:rules` (emulator) before the review, and the rules are deployed with the site.
To change the watcher, edit `scripts/land-watcher.sh` and run the installer again: the agent runs a copy
outside the repo, so a branch switch never edits a running script.
