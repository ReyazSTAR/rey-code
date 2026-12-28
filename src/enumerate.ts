import { type Plan, show, valid } from "./ir";
import { ref, lit, call, evaluate, type Expr } from "./program";
import type { Task } from "./parser";

// Keep a single partial expression per observed output vector.
export function* expressions(task: Task, memory: Plan[]): Generator<Plan> {
  const { arity = 1, pairs, input } = task;
  const params = Array.from({ length: arity }, (_, i) => ({
    id: "x" + i,
    type: "number" as const,
  }));
  const rows = pairs.map(([x]) =>
    Array.isArray(x) ? (x as number[]) : [x as number],
  );
  const envs = rows.map((row) =>
    Object.fromEntries(params.map(({ id }, i) => [id, row[i]])),
  );
  const constants = new Set([0, 1, 2, 3]);
  for (const [i, [, y]] of pairs.entries()) {
    if (typeof y !== "number") return;
    for (const x of rows[i])
      for (const c of [y - x, x - y, y / x, y])
        if (Number.isFinite(c) && Math.abs(c) <= 10000) constants.add(c);
  }
  const seen = new Set<string>(),
    levels: Expr[][] = [[], params.map((p) => ref(p.id))];
  const seeds = [...levels[1], ...[...constants].slice(0, 20).map(lit)];
  const fragments = new Map<string, Expr>();
  function collect(e: Expr): boolean {
    if ("literal" in e) return typeof e.literal === "number";
    if ("ref" in e) return params.some((p) => p.id === e.ref);
    if (
      !("call" in e) ||
      !["+", "-", "*", "/"].includes(e.call) ||
      !e.args.every(collect)
    )
      return false;
    if (fragments.size < 12 && trace(e).length <= 2) fragments.set(show(e), e);
    return true;
  }
  for (const entry of memory) {
    const end = entry.program?.body.at(-1);
    if (end?.do === "return") collect(end.value);
  }
  seeds.push(...fragments.values());
  const operators = ["+", "*", "-", "/"];
  const weight = (op: string) =>
    memory.filter((m) => m.ops.includes(op)).length;
  const cost = (op: string) => (op === "/" ? 3 : 1) + 1 / (1 + weight(op));
  operators.sort((a, b) => cost(a) - cost(b));
  let work = 0;
  for (let depth = 1; depth <= 3; depth++) {
    const next: Expr[] = [];
    for (const a of levels[depth])
      for (const b of seeds)
        for (const op of operators) {
          if (++work > 8000) return;
          const value = call(op, a, b);
          const outputs = envs.map((env) => evaluate(value, env));
          if (!outputs.every(valid) || seen.has(show(outputs))) continue;
          seen.add(show(outputs));
          if (next.length < 160) next.push(value);
          yield {
            input,
            ops: [...trace(value), "return"],
            program: {
              name: "calculate",
              params,
              body: [{ do: "return", value }],
            },
          };
        }
    levels.push(next);
  }
}
export function trace(e: Expr): string[] {
  return "call" in e ? [...e.args.flatMap(trace), e.call] : [];
}
