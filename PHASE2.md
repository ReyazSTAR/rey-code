# Rey Code • Phase 2

The Phase 2 implementation was reconstructed on the Phase 1 checkout from the earlier development session. Build the single-file edition with `npm ci` and `npm run standalone` on Node 24. Open **Rey-Code.html** in a browser that supports JavaScript and blob workers. The ZIP also includes the hosted production build in dist.

## Try it

Send these messages in order.

1. `Write a function named invoice with parameters qty and unitCost that returns qty times unitCost plus 7`
2. `Make it shorter.`
3. `Add input validation.`
4. `Explain how this works.`
5. `Undo the last change.`

Use a JSON array like `[3,12]` for multiple arguments in Preview. For zero arguments use `null`. In example prompts use the prefix `inputs:` to distinguish multiple numeric arguments from a single array input.

| Request | Behavior |
| --- | --- |
| `inputs: [1,2] -> 5; [3,4] -> 11; [6,-1] -> 4; [2,0] -> 2` | Search over two arguments |
| `Reverse a string then repeat it three times then uppercase` | Compose string transformations |
| `Return "Hello, {person}!" with parameter person` | Interpolate a named parameter |
| `Square each negative odd number then sum then add 3` | Filter, map, reduce and adjust |
| `When I say "shout", I mean convert text to uppercase.` | Confirm with yes, then try “shout text” |

Use quotes for exact punctuation. Sign classification returns “zero” for zero. Missing ranks return null. “Handle empty arrays” inserts a null guard. “Add another parameter” extends an addition or multiplication. Input validation returns null for invalid types. Printed output is captured for comparison with expected results.

## Architecture and boundaries

- **Language.** language.ts tokenizes requests, identifies names, values and roles, applies aliases and bounded spelling corrections, and reports ambiguous matches. Recognition coverage is a heuristic rather than a calibrated probability. The grammar depends on English word order and cannot resolve every qualifier.
- **Programs.** program.ts extends the pipeline in ir.ts with a statement tree, interpreter and JavaScript emitter. Expressions include literals, references, comparisons, arithmetic, logical operations, concatenation, arrays, objects, conditional branches and known primitive calls. Statements include declarations, assignments, loops, prints and returns. Objects and while loops are internal capabilities. The UI accepts scalar, null or numeric array outputs. Recursive calls are unavailable.
- **Planning.** planner.ts lowers clauses into subgoals. goals.ts parses expressions by precedence and builds dependency links. search.ts backtracks through typed graph edges with memoized reachability. enumerate.ts explores up to six numeric arguments, 20 constants, 12 fragments, 160 retained expressions per frontier, three extension rounds and 8,000 expansion attempts. Partial outputs prune equivalent candidates on given examples. Windows of 12 candidates are ordered by estimated work and verified primitive usage. The first interpreter and emitted JavaScript match wins. Direct instructions usually have one plan. Example matches may generalize differently.
- **Repair.** repair.ts reads a constrained return expression and proposes operator changes, constant adjustments, branch modifications, inserted operations and subtree replacement. Only fully verified candidates are accepted. Rebuilding a return can correct missing syntax. Arbitrary source edits can be lost if repair falls back to the verified plan.
- **Learning.** memory.ts preserves the original IndexedDB verified records. knowledge.ts uses a separate learning-v2 record. Vocabulary is confirmed, deduplicated and reversible. Programs retain their fragments and plans. Observed links, failures, corrections and strategy counts are visible under Knowledge. Export includes private local prompts and source. Import validates vocabulary and replays up to 512 prompts in a worker. Imported code never runs. Contextual, timed-out or mismatched entries can be skipped. Statistics are local.
- **Conversation.** conversation.ts edits verified trees. The app retains up to 32 undo versions during a conversation. Saved verified files persist across reloads. Undo and active search checkpoints are session-only. Files opened locally can face browser storage restrictions.
- **Resources.** Four modes retain worker cancellation, search timeouts and editor isolation. Statement plans allow 32 operations. Explicit ranges are bounded at 512 items. The interpreter counts block entries and the emitter guards while loops. The 100 MB persistent knowledge ceiling has earlier eviction at 12 MB of solutions plus a 200 KB learning limit. The 128 MB working memory target is advisory. No model, external AI service, backend, recursive self-modification or WebAssembly is required.

## Verification in this environment

- `npm test` passed 52 tests including all 20 original tests and eight transfer cases.
- `node_modules/.bin/tsx tests/evaluate.ts` passed 48 of 48 seeded requests and rejected all 13 unsupported, ambiguous or oversized probes. Five of six repairs used targeted edits. One restored a verified subtree. All six passed output probes.
- [Measured results](evaluation.json) cover 1,382 scored candidates, 54 JavaScript executions, 59.237 ms of search, 52 entries using 67,141 serialized bytes and a 12,644,296 byte Node heap sample. The sample is not peak memory. Timing excludes parsing, browser startup and worker transport. These previously known evaluation cases include 36 variations of three patterns. They are regression checks for the restored build.
- Chromium passed `node tests/browser.mjs` against the production preview, `STANDALONE=1 node tests/browser.mjs` and `node tests/offline-phase2.mjs`. These exercised desktop and mobile layouts, offline persistence, cancellation, timeout, resumption, repair, vocabulary rollback, import, export and conversational editing. Standalone checks used disabled networking with only the HTML document supplied at a test origin. Direct local file navigation remains unverified.
