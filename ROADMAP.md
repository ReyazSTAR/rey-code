# Rey Code Phase 3 roadmap

Phase 3 aims to improve how Rey Code solves programming problems through symbolic reasoning, reusable abstractions and controlled experiments. Start with [PROGRESS.md](PROGRESS.md). Read the shared rules and the requested milestone. Work on one milestone per task.

Use numbered milestones in the form **Phase 3.1**, **Phase 3.2** and so on. The former lettered milestones A through G correspond to 3.2 through 3.8 in order.

## Shared rules

- Extend the Phase 2 implementation. Preserve existing tests, IndexedDB knowledge, mobile layout, offline operation and standalone HTML delivery.
- Use local symbolic computation. No models, external AI services, API keys or required backend. Keep acceptance tasks separate from generation rules. Never present a built-in algorithm or complete template as a discovery.
- Show actual plans, candidates, traces, failures and measurements. Ask for clarification when ambiguity changes behavior. Report unsupported requests and unmeasured outcomes explicitly.
- Keep learned knowledge within 100 MB and target 128 MB working memory and near-zero idle CPU. Separate user files from evictable learning data. Make background learning optional. Preserve Eco, Balanced, Research and Unlimited modes, isolation, bounded loops and recursion, cancellation, timeouts, checkpoints and recovery in every mode.
- Keep generated strategies declarative and reversible. They cannot change application source, isolation, budgets, permissions, benchmarks, expected answers or promotion criteria. No unrestricted self-modification.
- Establish a baseline before changes. Add independent checks for new behavior and run the relevant commands in PROGRESS.md. Update that file with evidence and remaining gaps. Commit verified work. When pushing to main, preserve history, avoid force pushes and verify the remote commit.

## 3.1 — Problem decomposition and multi-function planning

Split supported formulas and pipelines into helper functions, resolve named dependencies and share intermediate results. Verify generated JavaScript against the interpreter and test independent inputs. See the [examples and limits](PHASE31.md).

## 3.2 — Symbolic reasoning and algorithm synthesis

**Goal.** Solve unfamiliar tasks by combining typed operations. Begin with the parser, planner, goal graph, IR, interpreter and search worker.

- Represent goals, constraints, dependencies and success conditions. Combine forward and backward reasoning, pattern matching, unification, example-derived hypotheses, analogous verified plans and backtracking.
- Extend the interpreted and emitted language with bounded recursion, nested loops, helper functions, accumulators, early returns, error handling, nested collections, dictionaries, sets, maps, stacks and queues.
- Combine top-down sketches with bottom-up enumeration, type constraints, partial evaluation, symbolic execution, iterative deepening and counterexample-guided refinement. Rank candidates by cost and prune equivalent behavior.
- Distinguish built-ins, synthesized programs, verified reuse and learned abstractions in the interface.

**Verify.** Compare generated programs with independent oracles on unseen inputs. Cover factorial, Fibonacci, primality, GCD, LCM, array reversal, deduplication, sorting, median, average, character frequency, palindrome detection, mode and flattening. Exercise multiple inputs, discovered constants and conditionals. Test cancellation, recursion depth and exhaustion.

Include unfamiliar compositions such as averaging squared distinct positives, finding the three largest distinct evens, counting words above a length threshold, reversing each word in place, grouping numbers by sign and averaging only valid numbers. Record unsupported cases individually.

## 3.3 — Discover and reuse abstractions

**Goal.** Extract reusable operations from verified programs.

- Find repeated ASTs, operation sequences, loops, branches and helper structures. Generalize differing constants and inputs through typed anti-unification.
- Store each abstraction with ID, version, parameters, types, preconditions, AST, provenance, tests, limitations, usage, outcomes and cost estimates.
- Test source examples, independent boundary cases and novel combinations. Reject duplicates, unsafe candidates and abstractions without measured utility. Support inspection, deletion and rollback.

**Verify.** Learn a parameterized mapping from several different multipliers, then try unseen multipliers and another operation family. Compare correctness and search work with reuse enabled and disabled. Reject misleading similarities.

## 3.4 — Autonomous debugging

**Goal.** Repair defects while preserving unrelated code.

- Parse edited source into an AST. Use type, control-flow and data-flow analysis, isolated traces, failed assertions and minimized counterexamples to localize faults.
- Try variable, operator, constant, branch, loop and subtree edits, including statement insertion, deletion and safe reordering. Rank by correctness, regressions, edit size, complexity and execution cost.
- Rerun regression tests and newly generated adversarial cases before accepting changes. Label restoration separately from targeted repair.

**Verify.** Test off-by-one loops, incorrect comparisons, missing returns, wrong accumulators or variables, empty-input guards and broken event listeners. Use a fixture for event handling until 3.6 provides integrated previews.

## 3.5 — Controlled strategy improvement

**Goal.** Make improvements measurable, explainable and reversible.

- Analyze failure patterns, redundant search and expensive plans. Propose restricted changes to ordering, retrieval, weights, pruning, decomposition and repair selection.
- Run alternatives in isolation against the current strategy under equal budgets. Separate development, validation and held-out tasks. Define promotion thresholds and regression limits before evaluating. Keep hidden answers outside strategy access.
- Provide Off, Assisted (default) and Automatic modes. Off uses existing knowledge without creating strategies. Assisted requires confirmation. Automatic may promote only verified, permitted configurations.
- Show versions, proposed changes, evidence, rejections and regressions. Support automatic and manual rollback.

**Verify.** Exercise all modes, reject unsafe and regressing configurations, restore the prior version after reload and demonstrate that evaluation criteria cannot be changed by a strategy. Report a neutral or negative result when no candidate improves the baseline.

## 3.6 — Multi-file projects and isolated preview

**Goal.** Generate and edit interconnected HTML, CSS, JavaScript, JSON and text files.

- Build a local project filesystem with folders, file operations, confirmed deletion, tabs, search, snapshots, diffs, undo, redo and ZIP import/export.
- Track imports, exports, calls, data dependencies, selectors, DOM elements and listeners. Plan state, layout, styling, events, validation and integration from reusable primitives.
- Isolate previews from host storage, other projects, network and sensitive APIs. Provide reset, termination, responsive sizes, console output, errors and interaction tests.

**Verify.** Test a calculator, to-do list, unit converter, temperature converter, stopwatch, countdown, quiz, expense tracker, notes app and statistics calculator. Vary requirements and test behavior through clicks, keyboard input and forms. Test round trips, isolation, timeouts and event repair. Document browser limitations.

## 3.7 — Memory, conversation and interface

**Goal.** Preserve knowledge and user intent across sessions and edits.

- Migrate Phase 2 data safely. Index vocabulary, programs, abstractions, plans, failures, counterexamples, repairs, strategies and preferences by structure and type. Deduplicate, consolidate, track conflicts and forget ineffective learning without deleting projects.
- Track active project, file, function, requirements, constraints, unresolved questions and versions. Resolve references, exceptions, negative requirements and corrections across messages.
- Integrate Agent, Editor, Preview, Knowledge, Self-improvement and Performance views. Explain decisions from execution evidence. Support inspection, import/export and rollback.

**Verify.** Build an average function, exclude negatives, handle empty input, rename it, add a page and reset button, explain it, then undo only the interface edit. Check reload, migration, storage pressure, malformed imports, project separation and mobile usability.

## 3.8 — Independent evaluation and delivery

**Goal.** Establish what improved and document what remains unsupported.

- Compare a clean engine, verified memory, learned abstractions and improved strategies using identical inputs and budgets. Keep evaluation tasks separate from training and generation. Preserve the original regression suites.
- Include unseen paraphrases, typos, randomized identifiers and literals, algorithms, composition, examples, transfer, repairs, projects, conversation, unsupported requests, exhaustion, isolation, migration and offline operation.
- Report denominators, failures, skips, correctness, generalization, reuse, candidates, time, storage and available memory estimates. Separate targeted repairs from restoration. Record seeds and reproduction commands.

**Verify and deliver.** Rebuild and test the production app and self-contained HTML offline. Check the ZIP contents. Provide source, tests, benchmark data, architecture, learning and security documentation, supported capabilities, limitations and remaining work. Verify the final Git revision.
