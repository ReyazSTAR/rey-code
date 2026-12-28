# Rey Code Phase 3.1

Rey can split a calculation into JavaScript helpers and connect them in one public function. The helpers and entry point stay together in the editor, download and saved plan.

## Try checkout

Select the checkout prompt in Examples or paste this request.

> Build a function named checkout with parameters qty and price calculate subtotal as qty times price then calculate discount as subtotal times 0.1 then return subtotal minus discount.

Preview accepts `[3,20]` and returns `54`. The entry point calls `calcSubtotal(qty, price)` once and passes its result to `calcDiscount(subtotal)`. Ask “Explain how this works” to see the dependencies. Try “Add input validation” or “Then add 5” to edit the entry point.

For tax on the discounted amount, use the following request.

> Build a function named checkout with parameters qty and price that calculates subtotal as qty times price then calculates net as subtotal times 0.9 then calculates tax as net times 0.05 then returns net plus tax.

For `[5,20]` the result is `94.5`. These examples use JavaScript numbers without currency rounding.

## How planning works

- The planner extracts intermediate operations from arithmetic formulas with at least three operations and supported pipelines with at least three clauses, such as “Reverse a string then uppercase then repeat it three times”. It shares identical subexpressions and keeps the final operation in the entry point. Control flow, nullable intermediate extrema and plans that would exceed the operation budget skip automatic extraction.
- For named calculations use numeric parameters, separate stages with “then” and end with “return”. Each stage uses “calculate NAME as EXPRESSION” or “compute NAME as EXPRESSION”. Names are case-sensitive. References may point forward. The planner follows dependencies from the return expression and rejects cycles, unused definitions, unknown operands, duplicate names and incompatible types.
- The interpreter evaluates stage expressions in dependency order. The emitter turns each stage into a separate function with only its referenced arguments. Verification compares the generated entry point with interpreter outputs on the existing fixtures. This checks agreement on those inputs. It cannot establish intent or general correctness.
- The existing limits include six public parameters, 100 request tokens and 32 operations including statements. This grammar does not infer arbitrary applications from broad descriptions. Helpers are local to one generated file. Repair restores the full verified set of functions and can discard manual edits.

## Reproduce the checks

Run `npm ci`, `npm test`, `node_modules/.bin/tsx tests/evaluate.ts` and `npm run standalone` on Node 24. Run `node tests/offline-phase31.mjs` for checkout generation, Preview and reload. This Chromium test supplies the standalone HTML at a test origin with networking disabled. Direct file navigation depends on browser policy and storage access.
