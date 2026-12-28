import { synthesize, measurements } from "./synthesis";
import { operations, domains } from "./operations";
import { applications, mappings, type Abstraction } from "./abstractions";
import { repairs, diagnose, type Failure } from "./repair";
import { expressions } from "./enumerate";
import { argsFor } from "./program";
import {
  type Plan,
  type Value,
  graph,
  kind,
  show,
  resultValue as valid,
  interpret,
  javascript,
  nameOf,
} from "./ir";
import type { Task } from "./parser";
export const modes = {
  Eco: [100, 500],
  Balanced: [2000, 2000],
  Research: [25000, 10000],
  Unlimited: [Infinity, Infinity],
};
export type Mode = keyof typeof modes;
export type Job = {
  task: Task;
  memory: Plan[];
  mode: Mode;
  skip: number;
  failure?: Failure;
  rules?: Abstraction[];
  evidence?: Task["pairs"][];
};
export function* enumerate(
  { task, memory }: Job,
  work = measurements(),
): Generator<Plan> {
  const { input, plan, pairs } = task;
  if (plan?.program) {
    yield plan;
    return;
  }
  if (!plan)
    for (const entry of memory) {
      const p = entry.program;
      if (
        p &&
        p.params.length === (task.arity ?? 1) &&
        entry.input === input &&
        (task.arity
          ? p.params.every((a) => a.type === "number")
          : p.params[0].type === input) &&
        entry.ops.some(
          (op) => Object.hasOwn(operations, op) || op === "choose",
        ) &&
        entry.ops.every(
          (op) =>
            Object.hasOwn(operations, op) ||
            Object.hasOwn(graph, op) ||
            ["choose", "return", "helper", "<", ">", "*", "+", "-"].includes(
              op,
            ),
        )
      ) {
        yield entry;
        continue;
      }
      if (
        p &&
        p.params.length === (task.arity ?? 1) &&
        p.params.every((a) => a.type === "number") &&
        (task.arity || input === "number") &&
        entry.ops.every((o) => ["+", "-", "*", "/", "return"].includes(o))
      )
        yield entry;
    }
  if (task.arity) {
    yield* synthesize(task, memory, work);
    yield* expressions(task, memory);
    return;
  }
  const known = new Set<string>();
  for (const p of memory) {
    if (
      p.program ||
      p.input !== input ||
      (plan && show(plan.ops) !== show(p.ops)) ||
      known.has(show(p.ops))
    )
      continue;
    known.add(show(p.ops));
    yield p;
  }
  if (plan) {
    if (!known.has(show(plan.ops))) yield plan;
    return;
  }
  yield* mappings(task);
  const target = pairs.find((p) => p[1] !== null)?.[1];
  const edges = Object.entries(graph);
  const reachable = new Map<string, boolean>();
  function compatible(type: string, depth: number): boolean {
    if (!depth) return target == null || kind(target) === type;
    const key = type + ":" + depth;
    if (!reachable.has(key))
      reachable.set(
        key,
        edges.some(([, e]) => e.from === type && compatible(e.to, depth - 1)),
      );
    return reachable.get(key)!;
  }
  function* walk(p: Plan, type: string, depth: number): Generator<Plan> {
    if (!depth) {
      if ((target == null || kind(target) === type) && !known.has(show(p.ops)))
        yield p;
      return;
    }
    for (const [op, e] of edges) {
      if (
        e.from !== type ||
        !compatible(e.to, depth - 1) ||
        (depth > 1 && e.to === "boolean")
      )
        continue;
      if (
        p.ops.at(-1) === op &&
        [
          "positive",
          "negative",
          "even",
          "odd",
          "reverse",
          "uppercase",
        ].includes(op)
      )
        continue;
      yield* walk({ input, ops: [...p.ops, op] }, e.to, depth - 1);
    }
  }
  for (let d = 0; d <= 6; d++) {
    yield* walk({ input, ops: [] }, input, d);
    if (d === 1) yield* synthesize(task, memory, work);
    if (d === 2 && input === "number" && typeof target === "number")
      yield* expressions(task, memory);
  }
}
export function run(job: Job, report: (n: number) => void) {
  const started = performance.now(),
    [limit, ms] = modes[job.mode],
    { pairs } = job.task;
  let tried = 0,
    executed = 0,
    best = -1,
    stale = 0;
  const comparison: { ops: string[]; passed: number; cost: number }[] = [];
  const use = new Map<string, number>();
  for (const p of job.memory)
    for (const op of p.ops) use.set(op, (use.get(op) ?? 0) + 1);
  const cost = (p: Plan) =>
    p.ops.reduce(
      (sum, op) =>
        sum +
        1 +
        (["descending", "ascending", "distinct"].includes(op)
          ? 4
          : graph[op]?.from === "number[]" || op === "/"
            ? 2
            : 0) +
        1 / (1 + (use.get(op) ?? 0)),
      0,
    );
  let repair: string | undefined;
  const matches = new WeakMap<Plan, { id: string; n: number }>();
  const work = measurements();
  const usage: Record<string, number> = {};
  function* candidates() {
    if (job.failure && job.task.plan) {
      try {
        for (const edit of repairs(job.task, job.failure)) {
          repair = edit.reason;
          yield edit.plan;
        }
      } catch {
        /* an unexpandable plan can still be regenerated */
      }
      repair = "Regenerate verified plan";
    }
    if (job.task.plan) {
      yield* enumerate(job);
      return;
    }
    for (const { plan, id, n } of applications(job.task, job.rules ?? [])) {
      matches.set(plan, { id, n });
      yield plan;
    }
    let frontier: Plan[] = [];
    for (const p of enumerate(job, work)) {
      frontier.push(p);
      if (frontier.length === 12) {
        yield* frontier.sort((a, b) => cost(a) - cost(b));
        frontier = [];
      }
    }
    yield* frontier.sort((a, b) => cost(a) - cost(b));
  }
  const stats = () => ({
    tried,
    executed,
    usage,
    elapsed: performance.now() - started,
  });
  candidateLoop: for (const plan of candidates()) {
    if (tried < job.skip) {
      tried++;
      continue;
    }
    if (tried - job.skip >= limit || performance.now() - started >= ms)
      return { ...stats(), reason: "Budget reached" };
    tried++;
    if (tried > job.skip + 1 && (tried - 1) % 100 === 0) report(tried - 1);
    const match = matches.get(plan);
    if (match) usage[match.id] = (usage[match.id] ?? 0) + 1;
    let score = 0;
    for (const [x, y] of pairs) {
      let v: Value;
      try {
        v = interpret(plan, x);
      } catch {
        continue candidateLoop;
      }
      if (valid(v) && show(v) === show(y)) score++;
    }
    if (comparison.length < 6 || score > best)
      comparison.push({
        ops: plan.ops,
        passed: score,
        cost: Number(cost(plan).toFixed(3)),
      });
    if (score > best) {
      best = score;
      stale = 0;
    } else stale++;
    if (stale >= 5000) return { ...stats(), reason: "Search stagnated" };
    if (score !== pairs.length) continue;
    if (
      job.failure &&
      job.failure.actual.length === pairs.length &&
      job.failure.actual.every((v, i) => show(v) === show(pairs[i][1]))
    )
      return {
        ...stats(),
        reason: "Unsupported repair without a counterexample",
      };
    const source = javascript.generate(plan, pairs[0]),
      name = nameOf(plan);
    const logs: Value[] = [];
    const fn = new Function(
      "console",
      '"use strict";\n' + source + "\nreturn " + name,
    )({ log: (x: Value) => logs.push(x) });
    executed++;
    const actual: Value[] = pairs.map(([x]) => {
      logs.length = 0;
      const v = plan.program ? fn(...argsFor(plan.program, x)) : fn(x);
      return v === undefined ? (logs.length === 1 ? logs[0] : [...logs]) : v;
    });
    if (actual.every((v, i) => valid(v) && show(v) === show(pairs[i][1]))) {
      const reused = job.memory.some((m) => show(m) === show(plan));
      const builtins = plan.ops.filter(
        (op) => Object.hasOwn(operations, op) || Object.hasOwn(graph, op),
      );
      const origin = match
        ? "Learned abstraction"
        : reused
          ? "Verified reuse"
          : plan.ops.join() === "gcd,commonMultiple,return"
            ? "Built-in composition"
            : builtins.length === 1 &&
                !plan.ops.includes("recurrence") &&
                plan.ops.every((o) => o === "return" || builtins.includes(o))
              ? "Built-in operation"
              : job.task.plan
                ? "Planned composition"
                : "Synthesized from examples";
      return {
        ...stats(),
        solution: {
          comparison,
          abstraction: match,
          repair,
          diagnostic: job.failure ? diagnose(job.task, job.failure) : undefined,
          analysis: job.task.analysis,
          source,
          name,
          plan,
          pairs,
          actual,
          reused,
          origin,
          builtins,
          work,
          goal: {
            input: job.task.input,
            arity: plan.program?.params.length ?? 1,
            output: kind(pairs.find(([, y]) => y !== null)?.[1] ?? null),
            success:
              "Match all " +
              pairs.length +
              " checks in interpreter and JavaScript",
            constraints: builtins.flatMap(
              (op) => domains[op as keyof typeof operations] ?? [],
            ),
            requiredSteps: job.task.plan?.ops ?? [],
          },
        },
      };
    }
  }
  return { ...stats(), reason: "Unsupported within the search space" };
}
export type Result = ReturnType<typeof run>;
export type Solution = Extract<Result, { solution: unknown }>["solution"];
