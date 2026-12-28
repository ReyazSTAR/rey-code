# Rey Code progress

**Next task — 3A, symbolic reasoning and algorithm synthesis.** 3B was implemented first on the Phase 2 engine. See [shared rules](ROADMAP.md#shared-rules) and [3A](ROADMAP.md#3a--symbolic-reasoning-and-algorithm-synthesis).

## Short prompt for the next task

> Read PROGRESS.md and only the shared rules and 3A section of ROADMAP.md. Implement 3A, preserve existing behavior, run the relevant tests, update progress with evidence and limitations, commit and push to main. Verify the remote commit. Preserve the 3B transfer checks and run node tests/offline-3b.mjs after rebuilding.

## Milestones

| Phase | Status | Evidence or next check |
| --- | --- | --- |
| 1 | Implemented | Original engine and regression suite in `d2e5adc` |
| 2 | Implemented with limitations | [Phase 2 report](PHASE2.md) and [results](evaluation.json) at `1fea356` |
| 3A | Next | Establish current coverage and test typed algorithm synthesis |
| 3B | Implemented with limitations | [Transfer evidence](#3b--discover-and-reuse-abstractions) and [tests](tests/abstractions.test.ts) |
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
| Offline browser checks after building | `STANDALONE=1 npm run test:browser`, `node tests/offline-phase2.mjs` and `node tests/offline-3b.mjs` |

Keep the baseline results intact. Record later measurements separately. Browser checks require Chromium.

## Handoff after each task

Update the next task, short prompt and milestone row. Add a brief entry below with the change, commands run, actual results, unrun checks, remaining gaps and next action. Link supporting evidence. Mark partial work explicitly.

## 3B — Discover and reuse abstractions

Implemented before 3A at the user's request. The worker compares verified programs and closed call subtrees, normalizes input and local variable names, and replaces a differing numeric literal with a typed parameter. It requires three distinct bindings, replays source evidence, checks boundary inputs, compares generated JavaScript with the interpreter on a fresh binding and runs two Eco searches with identical source memory. Both must succeed and the proposed operation must reduce candidate checks. Knowledge shows the template, source bindings, tests, costs and usage. It supports disabling learning and reuse, deleting an operation and undoing the last library change. Existing IndexedDB records get defaults on load. Imported templates are ignored.

### Measurements

Baseline on Node 24 at `f623c71` passed 52 tests. After implementation `npm test` passed 58 tests. Before and after, `node_modules/.bin/tsx tests/evaluate.ts` solved 48/48, rejected 13/13 and checked 1,382 candidates, with five targeted repairs and one regeneration. The original evaluation file is unchanged.

Run `node_modules/.bin/tsx --test tests/abstractions.test.ts` for the independent transfer checks. Each comparison uses the same verified plans and Balanced budget, two example inputs and two additional inputs checked against an independent function. Each family was evaluated separately.

| Operation | Training constants | New constants | Correct with / without reuse | Candidates with reuse | Candidates without reuse |
| --- | --- | --- | --- | --- | --- |
| Multiply each array element | 4, 5, 6 | −13, 0.5, 23 | 3/3 and 3/3 | 1, 1, 1 | 25, 13, 25 |
| Add to a scalar | 9, 12, 14 | −13, 0.5, 23 | 3/3 and 3/3 | 1, 1, 1 | 49, 49, 49 |

Array addition showed no candidate savings and was rejected. Tests also cover conflicting evidence, duplicates, differing operators, excessive loops, branch and local bindings, common subtrees and fallback. Counts exclude discovery and trial work. No wall-time or heap improvement is claimed.

`npm run standalone`, production `npm run test:browser` with `npm run preview`, `STANDALONE=1 npm run test:browser`, `node tests/offline-phase2.mjs` and `node tests/offline-3b.mjs` passed. The last check covers learning, reload, usage, deletion, rollback and opt-out. Direct file navigation and the 128 MB target remain unverified.

### Scope and next action

One numeric parameter can vary per pattern. Discovery scans up to 64 recent plans and keeps up to 12 operations. Eligible structures include numeric expressions, numeric array transformations, local bindings, branches and fixed loops of up to 32 iterations. Standalone helper declarations, nested loops, multiple varying constants and arbitrary edited JavaScript are unsupported. Structural tests exercise loops and branches directly in the IR. Search tries learned candidates on examples only. Savings on these six tasks do not establish broader generalization. Implement 3A next, then extend discovery to any new helper ASTs.
