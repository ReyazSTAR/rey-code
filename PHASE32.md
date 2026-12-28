# Phase 3.2 — Symbolic reasoning and algorithm synthesis

## Try it

Submit a prompt, inspect **Goal and search evidence** and **Task decomposition**, then use Preview with another JSON input. The source and interpreter must agree with every example before a solution is saved.

| Prompt | Preview | Result |
| --- | --- | --- |
| Average squared distinct positives | `[-7,3,2,3,0]` | `6.5` |
| Find the three largest distinct evens | `[5,2,8,8,4,-2,10]` | `[10,8,4]` |
| Count words longer than 4 characters | `"three a hello"` | `2` |
| Reverse each word in place | `"one  two"` | `"eno  owt"` |
| Group numbers by sign | `[-4,2,0]` | `{"negative":[-4],"zero":[0],"positive":[2]}` |
| Average only valid numbers | `[null,false,3,"8",7,[9]]` | `5` |
| LCM of two numbers | `[-12,18]` | `36` |
| Flatten a nested array | `[[1,[2]],[],3]` | `[1,2,3]` |

To try synthesis without a named operation, submit one of these lines at a time.

```text
0 -> 3; 1 -> 4; 2 -> 11; 3 -> 26; 4 -> 63; 5 -> 152
-3 -> -6; -1 -> -2; 0 -> 7; 3 -> 10; 6 -> 13
[[[-2,2,3,3],6.5],[[4,5,4],20.5],[[-1],null],[[6,2,5],21.666666666666668]]
```

The first fits a two-term recurrence with seeds 3 and 4 and coefficients 2 and 1. Preview at 6 gives 367. The second fits different expressions on the two sides of zero. The third admits a pipeline combining distinct values, filtering, squaring and averaging. Finite examples can admit other answers. Verify new inputs before relying on the result.

## How plans are formed

- [Named requests](src/algorithms.ts) use a bounded grammar. Modifiers constrain a typed pipeline. The planner works backward from required intermediate types to insert operations such as tokenization and histogram construction. It uses Phase 3.1 helpers for intermediate results. Named commands derive check outputs from the interpreter. Independent expectations live in [tests](tests/phase32.test.ts).
- [Fixed operations](src/operations.ts) include factorial, Fibonacci, primality, GCD and primitives for collections. The interpreter and emitter implement them separately. These are built-ins. Combining them in a named plan is reported as planning. A verified memory hit or Phase 3.3 abstraction has its own label.
- [Example search](src/synthesis.ts) works forward from input vectors and backward from the required output type. It explores progressively deeper compositions, keeps one representative per type and observed result vector, and backtracks when checks fail. Verified operation frequencies influence ordering. The worker ranks batches by cost and checks emitted JavaScript on all rows. The expanded and equivalent counters refer to the additional symbolic search, while candidate counts measure complete plans tested by the worker.
- Numeric sketches infer two recurrence seeds from rows 0 and 1, constrain coefficients using rows 2 and 3, then verify remaining rows. The grammar permits integer coefficients from −3 through 3. A one-comparison conditional partitions the example rows into two paths with at least two examples each. The solver evaluates candidate terms on each path and adds failed witnesses to its active constraints. The inspector retains up to six such refinements.
- The new collection search considers up to 1,800 transitions, 160 retained states per layer and two million characters of vector keys. Depth is five for lists, four for strings and one for scalar primitives. The existing graph and numeric searches retain their own bounds. Worker cancellation, replay from candidate offsets, wall-clock timeouts and sandboxed preview remain in use.

## Behavior and limits

- Factorial accepts integers 0–170 with JavaScript number precision. Fibonacci and inferred recurrences accept indices 0–78. Primality tests positive integers through 16,777,216. GCD and LCM require safe integers. Out-of-range results can return null. The implementation does not offer arbitrary recursion or arbitrary user-defined loop synthesis.
- Empty averages, medians and modes return null. Mode ties use first occurrence. Numeric sorting is ascending by default. A request for more elements than available returns the available elements. Valid-number filtering keeps finite top-level numbers without converting strings.
- Nested numeric flattening accepts up to 16 levels inside the root and 512 total elements including nested arrays. Invalid leaves and excess depth raise errors. Stack traversal, queue traversal, maps, sets and dictionaries are available through specific operations. There is no general collection mutation language.
- Text operations use Unicode code points. Palindrome checks include case, punctuation and spaces. Words are whitespace-separated. A missing word-length threshold and an unspecified word reversal direction require clarification.
- Unsupported examples include factorial beyond 170, flattening objects, unconstrained recursion, and case-insensitive palindrome detection with punctuation removal. The tests cover the specified prompts and input families. They do not establish general English comprehension, peak memory, idle CPU or correctness on all unseen tasks.
