import { bind, patternKey, fragments, type Abstraction } from "./abstractions";
import { type Pair, type Value, interpret, show, valid, kind } from "./ir";
import { run, type Job, type Solution } from "./search";

import { argsFor, emitProgram } from "./program";

// Trial runs never learn. Both searches see the same three sources and
// have to solve a fourth instance with a previously unseen constant.
export function discover(
  job: Job,
  solution: Solution,
): Abstraction | undefined {
  if (
    !job.evidence ||
    !job.rules ||
    job.failure ||
    solution.abstraction ||
    job.rules.length >= 12
  )
    return;
  const started = performance.now();
  const collect = (plan: Solution["plan"]) => Array.from(fragments(plan));
  const prior = new Map<number, ReturnType<typeof collect>>();
  for (const { pattern, constant, plan: fragment } of fragments(
    solution.plan,
  )) {
    const key = patternKey(pattern);
    if (job.rules.some((r) => patternKey(r) === key)) continue;
    const sources = [
      {
        source: solution.plan,
        plan: fragment,
        pairs: solution.pairs,
        constant,
      },
    ];
    for (const [i, plan] of job.memory.slice(0, 64).entries()) {
      if (performance.now() - started > 100) return;
      if (!plan.ops.includes(pattern.ops[0])) continue;
      if (!prior.has(i)) prior.set(i, collect(plan));
      const match = prior.get(i)!.find((m) => patternKey(m.pattern) === key);
      if (match && !sources.some((s) => s.constant === match.constant))
        sources.push({
          source: plan,
          plan: match.plan,
          pairs: job.evidence[i],
          constant: match.constant,
        });
      if (sources.length === 3) break;
    }
    if (sources.length < 3) continue;
    try {
      const params = pattern.ast.params;
      const arity = params.length > 1 ? params.length : undefined;
      const inputs: Value[] = arity
        ? [-2, 0, 1.5, 8].map((x) => params.map((_, i) => x + i))
        : pattern.input === "number[]"
          ? [[], [0], [-3, 1.5, 0, 4]]
          : [0, -1, 0.5, 9];
      for (const s of sources) {
        const candidate = bind(pattern, s.constant);
        if (
          !s.pairs?.length ||
          s.pairs.some(
            ([x, y]) =>
              show(interpret(s.source, x)) !== show(y) ||
              show(interpret(candidate, x)) !== show(interpret(s.plan, x)),
          ) ||
          inputs.some(
            (x) => show(interpret(candidate, x)) !== show(interpret(s.plan, x)),
          )
        )
          throw Error("Source mismatch");
      }
      let n = 7;
      while (sources.some((s) => s.constant === n)) n++;
      const novel = bind(pattern, n);
      const fn = new Function(
        '"use strict";' + emitProgram(novel.program!) + ";return calculate",
      )();
      const tests: Pair[] = inputs.map((x) => [
        x,
        fn(...argsFor(novel.program!, x)),
      ]);
      const output = kind(tests[0][1]);
      const alternate = bind(pattern, n + 1);
      if (
        tests.some(
          ([x, y]) =>
            !valid(y) ||
            kind(y) !== output ||
            show(interpret(novel, x)) !== show(y),
        ) ||
        !tests.some(([x, y]) => show(interpret(alternate, x)) !== show(y))
      )
        continue;
      const rule: Abstraction = {
        ...pattern,
        id:
          "family-" +
          crypto.getRandomValues(new Uint32Array(1))[0].toString(16),
        version: 1,
        output,
        parameters: [...params, { id: "__slot", type: "number" }],
        preconditions: "Finite numeric inputs. Constant magnitude ≤ 10000.",
        provenance: sources.map((s) => ({
          name: s.source.program!.name,
          operations: s.source.ops,
          constant: s.constant,
        })),
        limitations:
          "One numeric slot. Example agreement does not prove generality.",
        attempts: 0,
        successes: 0,
        tests,
        cost: { without: 0, with: 0, operations: pattern.ops.length },
      };
      const trial: Job = {
        task: { input: pattern.input, arity, pairs: tests },
        mode: "Eco",
        skip: 0,
        memory: sources.map((s) => s.source),
      };
      const reuse = run({ ...trial, rules: [rule] }, () => {});
      if (
        !("solution" in reuse) ||
        !reuse.solution.abstraction ||
        reuse.solution.abstraction.n !== n
      )
        continue;
      const baseline = run(trial, () => {});
      if (!("solution" in baseline) || baseline.tried <= reuse.tried) continue;
      rule.cost.without = baseline.tried;
      rule.cost.with = reuse.tried;
      return rule;
    } catch {
      // A failed replay or invalid binding disqualifies only this pattern.
      continue;
    }
  }
}
