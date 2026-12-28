# Rey Code progress

**Next task — 3.2, symbolic reasoning and algorithm synthesis.** See [shared rules](ROADMAP.md#shared-rules) and [3.2](ROADMAP.md#32--symbolic-reasoning-and-algorithm-synthesis).

## Short prompt for the next task

> Read PROGRESS.md and only the shared rules and 3.2 section of ROADMAP.md. Implement 3.2, preserve existing behavior, run the relevant tests, update progress with evidence and limitations, commit and push to main. Verify the remote commit. Leave 3.3 for a separate task.

## Milestones

| Phase | Status | Evidence or next check |
| --- | --- | --- |
| 1 | Implemented | Original engine and regression suite in `d2e5adc` |
| 2 | Implemented with limitations | [Phase 2 report](PHASE2.md) and [results](evaluation.json) at `1fea356` |
| 3.1 | Implemented for supported expressions | [Multi-function planning](PHASE31.md) and [tests](tests/phase31.test.ts) |
| 3.2 | Next | Establish current coverage and test typed algorithm synthesis |
| 3.3 | Pending | Measure transfer from learned abstractions |
| 3.4 | Pending | Verify targeted repairs on independent counterexamples |
| 3.5 | Pending | Compare strategies and test promotion and rollback |
| 3.6 | Pending | Verify integrated projects and preview isolation |
| 3.7 | Pending | Check migration, conversation and mobile workflows |
| 3.8 | Pending | Publish reproducible comparisons and verified artifacts |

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
| Offline browser checks after building | `STANDALONE=1 npm run test:browser` and `node tests/offline-phase2.mjs` and `node tests/offline-phase31.mjs` |

Keep the baseline results intact. Record later measurements separately. Browser checks require Chromium.

## Handoff after each task

Update the next task, short prompt and milestone row. Add a brief entry below with the change, commands run, actual results, unrun checks, remaining gaps and next action. Link supporting evidence. Mark partial work explicitly.

### Phase 3.1 — Problem decomposition and multi-function planning

Rey now orders named calculations, extracts helpers and shares intermediate results. The [engine tests](tests/phase31.test.ts) cover independent inputs, invalid dependencies and edits. The [offline checkout test](tests/offline-phase31.mjs) covers generation, preview and reload.

All verification commands above passed on Node 24 with Chromium. All 63 engine tests passed. The seeded evaluation solved 48/48 cases and rejected 13/13 probes. Five repairs were targeted and one regenerated the plan. Both production and standalone browser suites passed. Browser policy blocked direct file navigation, so standalone tests used a test origin with networking disabled. Peak memory and idle CPU remain unmeasured.

Named stages require explicit arithmetic expressions. Repair restores the full helper set. Start 3.2 by measuring coverage on fresh algorithm tasks.
