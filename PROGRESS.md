# Rey Code progress

**Next task — 3.4, autonomous debugging.** See [shared rules](ROADMAP.md#shared-rules) and [3.4](ROADMAP.md#34--autonomous-debugging).

## Short prompt for the next task

> Read PROGRESS.md and only the shared rules and 3.4 section of ROADMAP.md. Implement 3.4, preserve existing behavior, run the relevant tests, update progress with evidence and limitations, commit and push to main. Verify the remote commit. Preserve the Phase 3.3 transfer checks.

## Milestones

| Phase | Status | Evidence or next check |
| --- | --- | --- |
| 1 | Implemented | Original engine and regression suite in `d2e5adc` |
| 2 | Implemented with limitations | [Phase 2 report](PHASE2.md) and [results](evaluation.json) at `1fea356` |
| 3.1 | Implemented for supported expressions | [Multi-function planning](PHASE31.md) and [tests](tests/phase31.test.ts) |
| 3.2 | Implemented with limitations | [Capabilities and limits](PHASE32.md) and [independent tests](tests/phase32.test.ts) |
| 3.3 | Implemented with limitations | [Transfer evidence](#phase-33--discover-and-reuse-abstractions) and [tests](tests/abstractions.test.ts) |
| 3.4 | Next | Verify targeted repairs on independent counterexamples |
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
| Offline browser checks after building | `STANDALONE=1 npm run test:browser`, `node tests/offline-phase2.mjs`, `node tests/offline-phase31.mjs`, `node tests/offline-phase32.mjs` and `node tests/offline-phase33.mjs` |

Keep the baseline results intact. Record later measurements separately. Browser checks require Chromium.

## Handoff after each task

Update the next task, short prompt and milestone row. Add a brief entry below with the change, commands run, actual results, unrun checks, remaining gaps and next action. Link supporting evidence. Mark partial work explicitly.

### Phase 3.1 — Problem decomposition and multi-function planning

Rey now orders named calculations, extracts helpers and shares intermediate results. The [engine tests](tests/phase31.test.ts) cover independent inputs, invalid dependencies and edits. The [offline checkout test](tests/offline-phase31.mjs) covers generation, preview and reload.

All verification commands above passed on Node 24 with Chromium. All 63 engine tests passed. The seeded evaluation solved 48/48 cases and rejected 13/13 probes. Five repairs were targeted and one regenerated the plan. Both production and standalone browser suites passed. Browser policy blocked direct file navigation, so standalone tests used a test origin with networking disabled. Peak memory and idle CPU remain unmeasured.

Named stages require explicit arithmetic expressions. Repair restores the full helper set. Phase 3.2 coverage is recorded below.

### Phase 3.3 — Discover and reuse abstractions

The worker compares verified programs and closed call subtrees, normalizes input and local variable names, and replaces a differing numeric literal with a typed parameter. It requires three distinct bindings, replays source evidence, checks boundary inputs, compares generated JavaScript with the interpreter on a fresh binding and runs two Eco searches with identical source memory. Both must succeed and the proposed operation must reduce candidate checks. Knowledge shows the template, source bindings, tests, costs and usage. It supports disabling learning and reuse, deleting an operation and undoing the last library change. Existing IndexedDB records get defaults on load. Imported templates are ignored.

### Measurements

Baseline on Node 24 at `f623c71` passed 52 tests. The standalone branch passed 58 tests. After merging Phase 3.1 (`cb64b82`), all 69 engine tests, the production and standalone browser suites and all three offline scripts passed. Before and after, `node_modules/.bin/tsx tests/evaluate.ts` solved 48/48, rejected 13/13 and checked 1,382 candidates, with five targeted repairs and one regeneration. The original evaluation file is unchanged.

Run `node_modules/.bin/tsx --test tests/abstractions.test.ts` for the independent transfer checks. Each comparison uses the same verified plans and Balanced budget, two example inputs and two additional inputs checked against an independent function. Each family was evaluated separately.

| Operation | Training constants | New constants | Correct with / without reuse | Candidates with reuse | Candidates without reuse |
| --- | --- | --- | --- | --- | --- |
| Multiply each array element | 4, 5, 6 | −13, 0.5, 23 | 3/3 and 3/3 | 1, 1, 1 | 25, 13, 25 |
| Add to a scalar | 9, 12, 14 | −13, 0.5, 23 | 3/3 and 3/3 | 1, 1, 1 | 49, 49, 49 |

Array addition showed no candidate savings and was rejected. Tests also cover conflicting evidence, duplicates, differing operators, excessive loops, branch and local bindings, common subtrees and fallback. Counts exclude discovery and trial work. No wall-time or heap improvement is claimed.

`npm run standalone`, production `npm run test:browser` with `npm run preview`, `STANDALONE=1 npm run test:browser`, `node tests/offline-phase2.mjs` and `node tests/offline-phase33.mjs` passed. The last check covers learning, reload, usage, deletion, rollback and opt-out. Direct file navigation and the 128 MB target remain unverified.

### Scope and next action

One numeric parameter can vary per pattern. Discovery scans up to 64 recent plans and keeps up to 12 operations. Eligible structures include numeric expressions, numeric array transformations, local bindings, branches and fixed loops of up to 32 iterations. Standalone helper declarations, nested loops, multiple varying constants and arbitrary edited JavaScript are unsupported. Structural tests exercise loops and branches directly in the IR. Search tries learned candidates on examples only. Savings on these six tasks do not establish broader generalization. Discovery of patterns across helper declarations remains open.

### Phase 3.2 — Symbolic reasoning and algorithm synthesis

Added typed collection and numeric operations, bounded recurrence and branch sketches, type-directed example search, and goal and search evidence. See [design, supported prompts and unsupported cases](PHASE32.md).

At `36e3b17`, 69 engine tests passed. None of the 20 named prompts in the initial coverage probe produced a plan. The [new tests](tests/phase32.test.ts) cover all 14 named algorithm families and six compositions with independent expected values for both the interpreter and generated JavaScript. They also check 60 seeded iterations (3271), example-only transfer, verified reuse, limits, counterexamples and Eco checkpoint recovery. All 96 tests passed with `npm test`.

The seeded evaluation (`node_modules/.bin/tsx tests/evaluate.ts`, seed 47981) held at 48/48 correct and 13/13 rejected. Five repairs were targeted and one regenerated. Candidate checks increased from 1,382 to 1,405. The original evaluation file is unchanged. The six Phase 3.3 transfer cases still used 6 checks with reuse and 210 without.

On Node 24, `npm run standalone` and the production and standalone Chromium suites passed, including mobile, interruption and timeout checks. All four offline scripts in the verification table passed. [Phase 3.2 offline checks](tests/offline-phase32.mjs) exercise nested lists, dictionaries, helper composition, recurrence synthesis, preview, reload and cancellation. These tests serve the standalone file at a test origin with networking disabled. Direct file navigation, peak memory and idle CPU remain unverified. Phase 3.3 was already integrated, so Phase 3.4 is next.
