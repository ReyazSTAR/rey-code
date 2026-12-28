import {
  type Plan,
  type Value,
  graph,
  kind,
  show,
  valid,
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
export type Job = { task: Task; memory: Plan[]; mode: Mode; skip: number };
export function* enumerate({ task, memory }: Job): Generator<Plan> {
  const { input, plan, pairs } = task;
  const known = new Set<string>();
  for (const p of memory) {
    if (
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
  const target = pairs.find((p) => p[1] !== null)?.[1];
  function* walk(p: Plan, type: string, depth: number): Generator<Plan> {
    if (!depth) {
      if ((target == null || kind(target) === type) && !known.has(show(p.ops)))
        yield p;
      return;
    }
    for (const [op, e] of Object.entries(graph)) {
      if (e.from !== type || (depth > 1 && e.to === "boolean")) continue;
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
  for (let d = 0; d <= 6; d++) yield* walk({ input, ops: [] }, input, d);
}
export function run(job: Job, report: (n: number) => void) {
  const started = performance.now(),
    [limit, ms] = modes[job.mode],
    { pairs } = job.task;
  let tried = 0,
    executed = 0,
    best = -1,
    stale = 0;
  const stats = () => ({
    tried,
    executed,
    elapsed: performance.now() - started,
  });
  for (const plan of enumerate(job)) {
    if (tried < job.skip) {
      tried++;
      continue;
    }
    if (tried - job.skip >= limit || performance.now() - started >= ms)
      return { ...stats(), reason: "Budget reached" };
    tried++;
    if (tried > job.skip + 1 && (tried - 1) % 100 === 0) report(tried - 1);
    let score = 0;
    for (const [x, y] of pairs) {
      const v = interpret(plan, x);
      if (valid(v) && show(v) === show(y)) score++;
    }
    if (score > best) {
      best = score;
      stale = 0;
    } else stale++;
    if (stale >= 5000) return { ...stats(), reason: "Search stagnated" };
    if (score !== pairs.length) continue;
    const source = javascript.generate(plan, pairs[0]),
      name = nameOf(plan);
    const fn = new Function('"use strict";\n' + source + "\nreturn " + name)();
    executed++;
    const actual: Value[] = pairs.map(([x]) => fn(x));
    if (actual.every((v, i) => valid(v) && show(v) === show(pairs[i][1])))
      return {
        ...stats(),
        solution: {
          source,
          name,
          plan,
          pairs,
          actual,
          reused: job.memory.some((m) => show(m) === show(plan)),
        },
      };
  }
  return { ...stats(), reason: "Unsupported within the search space" };
}
export type Result = ReturnType<typeof run>;
export type Solution = Extract<Result, { solution: unknown }>["solution"];
