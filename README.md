# Rey Code

A local TypeScript coding workspace for JavaScript functions with zero, one or multiple inputs. The engine uses grammar rules, typed composition, a reference interpreter and bounded search. It has no model weights, external AI calls, API keys, telemetry or runtime dependencies on a backend.

See [project progress](PROGRESS.md), the [roadmap](ROADMAP.md), [Phase 3.2 symbolic reasoning and algorithm synthesis](PHASE32.md), [Phase 3.1 multi-function planning](PHASE31.md) and the [Phase 2 architecture and results](PHASE2.md). Open **Rey-Code.html** in a browser that allows JavaScript and blob workers to use the single-file edition.

## Run and verify

Use Node 22.12+ or Node 24. Install dependencies once with `npm ci`. Run `npm run build` followed by `npm run preview`. Open [localhost on port 3000](http://localhost:3000) and wait for **Offline ready**. The green status dot represents the same state in the compact layout after caching. Install with your browser's app menu or Add to Home Screen. The app works after the static host becomes unreachable, provided the browser retains its storage.

Serve the entire `dist/` directory at the root of an HTTPS origin or localhost. Opening HTML directly from disk does not support service workers. The production build includes a versioned cache of the HTML, bundled fonts, scripts, worker, icons and styles. For development use `npm run dev` on a separate origin. Development mode skips service worker registration.

- `npm test` runs the engine suite, including independently specified inputs and outputs in [heldout.test.ts](tests/heldout.test.ts). These cases are never imported by the application.
- With the production preview running, `npm run test:browser` exercises desktop and mobile layouts, edited code, timeouts, regeneration, IndexedDB, offline synthesis, interruption and resumption. Set `CHROMIUM` to a local Chrome or Chromium executable if it differs from `/usr/bin/chromium`.

## Try it

A fresh installation runs the positive-sum prompt through the real engine. Subsequent visits restore the last saved verification. Start a new conversation with the pencil icon. Files and Knowledge show verified functions. On mobile, tap a response's file card to switch to the editor. Use Run to test edits or Preview to evaluate a JSON value. Download edits before switching files. Manual changes are temporary and never inserted into solution memory.

| Request | Behavior |
| --- | --- |
| Create a function that doubles a number. | Numeric transformation |
| Check whether a number is even. | Boolean predicate |
| Find the largest number in an array. | Maximum or null for empty input |
| Reverse a string. | Reversal by Unicode code point |
| Sum all positive numbers in an array. | Filter followed by reduction |
| Then square the result. | Extend the previous plan after checking its output type |
| Count negative odd numbers in an array then square the result. | Two filters, count and square |
| `2 → 5; 3 → 7; -1 → -1` | Search for a matching program, such as doubling then incrementing |
| `[[[1,-8,2],3],[[-7,4],4],[[],0],[[3,5],8]]` | Search using JSON pairs |

Use two to 32 distinct examples with consistent types. Repeated inputs with conflicting labels are ambiguous. A finite set of examples can have many explanations. The selected match is only verified on the supplied cases. Test unseen values in Preview. Arithmetic follows JavaScript number semantics. Input arrays are limited to 512 finite numbers and strings to 2,048 UTF-16 units. Reversal does not group grapheme clusters. String length counts UTF-16 units.

## Architecture

1. [parser.ts](src/parser.ts) recognizes example syntax with regular expressions and normalizes imperative phrases and synonyms. A recursive descent parser implements the following core grammar after normalization. Semantic actions order the operations, resolve overloaded predicates and check types. An initial `then` extends the previous plan. Unknown tokens and type errors produce explicit messages.

   ```ebnf
   Command   = ["then"], Expr, {"then", Expr} ;
   Expr      = Unary, Expr | Unary, [Scalar] | Aggregate, Array | Filter, Array | Map, Array ;
   Array     = {Filter}, ["number"], {"array"} ;
   Scalar    = "number" | "string" ;
   Aggregate = "sum" | "max" | "min" | "count" ;
   Filter    = "positive" | "negative" | "even" | "odd" ;
   Map       = ("double" | "square"), "each" ;
   ```

2. [ir.ts](src/ir.ts) models types as graph vertices and primitives as directed edges. A plan is an input kind and ordered operations. The tree builder infers each node's output and propagates nullable extrema. An interpreter provides expected values for language requests on fixed fixtures. A separate emitter walks the AST and produces JavaScript. Those fixture checks validate the emitter against the interpreter. They cannot prove the parser understood the user. Independent held-out tests address that gap.
3. [search.ts](src/search.ts) follows the requested plan for commands. Example synthesis tries compatible saved plans in recency order, then enumerates shortest typed compositions first, including identity. It prunes duplicate plans, redundant adjacent operations and incompatible types. Partial example scores drive stagnation detection. Only exact matches advance to generated JavaScript execution. All outputs must match before a solution can be stored.
4. [worker.ts](src/worker.ts) runs search and generated JavaScript off the main thread. Only engine-produced expressions with serialized JSON data enter this evaluator. [runner.ts](src/runner.ts) runs manual edits in a disposable worker inside a sandboxed, opaque-origin iframe with a restrictive content policy. The host tears it down after 1.8 seconds. Browser isolation is best effort. Avoid malicious code, excessive allocation and sensitive data. Edited code is never trusted for learning. **Repair** tests bounded expression changes and can fall back to restoring the verified plan. Save manual edits first.
5. [memory.ts](src/memory.ts) stores verified examples, outputs, source, plan, prompt, time and verification count in IndexedDB. Deduplication by input type and operation sequence retains the latest suite. Reuse requires fresh verification against new examples. The least frequently verified entry, oldest on ties, is evicted first. Data stays in the current browser origin. Clearing site data removes both solutions and offline assets.
6. [app.ts](src/app.ts) connects CodeMirror, the worker controller and the mobile workspace. Search time is measured inside the worker. Manual run time includes launching the sandbox. The dashboard counts completed searches, including budget-limited slices. Interrupted work is excluded. Preview evaluates functions only. There is no HTML project runtime.

## Compute and storage

| Mode | Candidate limit per slice | Soft time limit |
| --- | ---: | ---: |
| Eco | 100 | 500 ms |
| Balanced | 2,000 | 2 s |
| Research | 25,000 | 10 s |
| Unlimited | None | None |

Time is checked between candidates. The host terminates a search after 30 seconds in every mode. Browser throttling can delay timers. Example enumeration stops at six operations, explicit commands at twelve. Previously saved plans can be longer than six. After 5,000 candidates without score improvement a slice pauses. Stop terminates the worker. Resume replays the deterministic enumeration to its last checkpoint, skipping completed evaluations. Checkpoints are in memory every 100 candidates and at slice boundaries. Refresh or a new request discards them. Idle pages run no search loop.

The knowledge ceiling is 100,000,000 bytes of UTF-8 JSON. Earlier eviction limits keep the active verified store within 12 MB and 512 entries. IndexedDB overhead and the app cache are separate. Storage eviction and browser quotas can reduce availability. The 128 MB working memory target is advisory. Streaming enumeration, bounded inputs, a limited chat history and disposable workers reduce pressure. The performance panel reports heap estimates where available. Browsers do not provide reliable per-worker heap caps or complete cross-browser accounting.

## Extension points

Add operations to the graph with both reference semantics and a backend emitter. Extend the grammar, then add unseen composition and boundary tests. For a second target, move emitter functions into a backend-specific table and supply a matching isolated runner. No WebAssembly is needed for the current primitives.

Phase 2 adds confirmed vocabulary, reusable arithmetic fragments, activity counts and bounded repairs. The engine cannot modify its own implementation.

## Single-file edition

Download Rey-Code.html and open it in a browser that allows local HTML and JavaScript. The file embeds the fonts, editor, engine, worker and styles. It requires no preview account or server. Browser settings can restrict local storage on file URLs. Download important functions before closing. Use the hosted build for PWA installation.

Rebuild with `npm run standalone`. Run `STANDALONE=1 npm run test:browser` to test the file in Chromium with networking disabled and a test origin serving only the HTML document.

## Learning operations offline

Send `multiply each number by 4`, `multiply each number by 5` and `multiply each number by 6` separately. Then try `[[[2,3],[34,51]],[[0,-1],[0,-17]]]`. The reasoning panel identifies a learned operation when it supplies the solution. Array arithmetic is built in. The engine learns which parameterized structure to try from verified programs.

Open **Knowledge** to inspect the source bindings, tests, trial candidate counts and usage. You can turn learning and reuse off, delete an operation or undo the last operation change. Verified solutions remain available with reuse turned off. See [Phase 3.3 measurements and limits](PROGRESS.md#phase-33--discover-and-reuse-abstractions).
