# Rey Code progress

**Next task — 3A, symbolic reasoning and algorithm synthesis.** Phase 3 implementation has not started. See [shared rules](ROADMAP.md#shared-rules) and [3A](ROADMAP.md#3a--symbolic-reasoning-and-algorithm-synthesis).

## Short prompt for the next task

> Read PROGRESS.md and only the shared rules and 3A section of ROADMAP.md. Implement 3A, preserve existing behavior, run the relevant tests, update progress with evidence and limitations, commit and push to main. Verify the remote commit. Leave 3B for a separate task.

## Milestones

| Phase | Status | Evidence or next check |
| --- | --- | --- |
| 1 | Implemented | Original engine and regression suite in `d2e5adc` |
| 2 | Implemented with limitations | [Phase 2 report](PHASE2.md) and [results](evaluation.json) at `1fea356` |
| 3A | Next | Establish current coverage and test typed algorithm synthesis |
| 3B | Pending | Measure transfer from learned abstractions |
| 3C | Pending | Verify targeted repairs on independent counterexamples |
| 3D | Pending | Compare strategies and test promotion and rollback |
| 3E | Pending | Verify integrated projects and preview isolation |
| 3F | Pending | Check migration, conversation and mobile workflows |
| 3G | Pending | Publish reproducible comparisons and verified artifacts |

## Recorded Phase 2 baseline

At `1fea356`, 52 automated tests passed, including 20 original tests. The seeded evaluation solved 48/48 known cases and rejected 13/13 invalid or oversized requests. Five repairs used targeted edits and one restored a verified subtree. The production and offline Chromium checks passed. Direct local file navigation was unverified.

These cases are regression checks for Phase 3. Reserve fresh held-out cases for measuring generalization. Phase 2 still has a bounded English grammar, limited repair syntax and no general recursive synthesis. The 128 MB working-memory target remains unproven.

## Verification commands

Run from the repository root using Node 24. Install with `npm ci` if dependencies are absent or the lockfile has changed.

| Purpose | Command |
| --- | --- |
| Engine regressions | `npm test` |
| Seeded evaluation | `node_modules/.bin/tsx tests/evaluate.ts` |
| Type check, production build and offline HTML | `npm run standalone` |
| Production browser checks | Start `npm run preview`, then run `npm run test:browser` in another shell |
| Offline browser checks after building | `STANDALONE=1 npm run test:browser` and `node tests/offline-phase2.mjs` |

Keep the baseline results intact. Record later measurements separately. Browser checks require Chromium.

## Handoff after each task

Update the next task, short prompt and milestone row. Add a brief entry below with the change, commands run, actual results, unrun checks, remaining gaps and next action. Link supporting evidence. Mark partial work explicitly.
