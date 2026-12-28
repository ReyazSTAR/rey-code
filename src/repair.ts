import { type Plan, type Value, show } from "./ir";
import { expand } from "./planner";
import { call, lit, ref, type Expr, emitProgram } from "./program";
import { trace } from "./enumerate";
import type { Task } from "./parser";

export type Failure = { source: string; actual: Value[]; error?: string };
export function diagnose(task: Task, f: Failure) {
  const i = task.pairs.findIndex(([, y], i) => show(y) !== show(f.actual[i]));
  if (f.error) return f.error.slice(0, 200);
  if (i < 0) return "No counterexample";
  const [x, y] = task.pairs[i],
    v = f.actual[i];
  return (
    (typeof v !== typeof y || Array.isArray(v) !== Array.isArray(y)
      ? "Type mismatch. "
      : "") +
    "Input " +
    show(x) +
    " expected " +
    show(y) +
    " received " +
    show(v)
  );
}
function* changes(e: Expr, constants: number[]): Generator<[string, Expr]> {
  if ("literal" in e && typeof e.literal === "number") {
    for (const c of constants)
      if (c !== e.literal) yield ["Adjust constant to " + c, lit(c)];
  }
  if ("condition" in e) {
    yield ["Swap branches", { ...e, yes: e.no, no: e.yes }];
    for (const k of ["condition", "yes", "no"] as const)
      for (const [reason, node] of changes(e[k], constants))
        yield [reason, { ...e, [k]: node }];
  }
  if ("call" in e) {
    for (const op of ["+", "-", "*", "/", ">", "<", "==="])
      if (e.args.length === 2 && op !== e.call)
        yield ["Substitute " + op, call(op, ...e.args)];
    for (const [i, child] of e.args.entries()) {
      yield ["Replace subtree with argument", child];
      for (const [reason, node] of changes(child, constants))
        yield [
          reason,
          call(e.call, ...e.args.map((v, j) => (j === i ? node : v))),
        ];
    }
  }
  for (const op of [
    "double",
    "square",
    "increment",
    "decrement",
    "reverse",
    "uppercase",
    "positive",
    "negative",
    "sum",
  ])
    yield ["Insert " + op, call(op, e)];
}
// Only read a constrained return expression from edited code. Never run it here.
export function* repairs(
  task: Task,
  f: Failure,
): Generator<{ plan: Plan; reason: string }> {
  if (!task.plan || f.source.length > 12000) return;
  const p = expand(task.plan),
    end = p.body.at(-1);
  if (end?.do !== "return") return;
  if (p.body.some((s) => s.do === "helper")) {
    yield { plan: task.plan, reason: "Restore verified functions" };
    return;
  }
  const target = end.value,
    match = f.source.match(/\breturn\s+([^;\n}]+)/);
  if (!match) return;
  const expression = match[1].trim().replace(/^\((.*)\)$/, "$1");
  const atom = (s: string): Expr | undefined =>
    p.params.some((a) => a.id === s)
      ? ref(s)
      : /^-?\d+(?:\.\d+)?$/.test(s)
        ? lit(+s)
        : undefined;
  const binary = expression.match(/^([\w$.-]+)\s*([+*/<>-])\s*([\w$.-]+)$/);
  let value = atom(expression);
  if (binary) {
    const a = atom(binary[1]),
      b = atom(binary[3]);
    if (a && b) value = call(binary[2], a, b);
  }
  if (!value && "condition" in target) {
    const sign = expression.match(/([<>])\s*(-?\d+)/);
    if (sign && "call" in target.condition)
      value = {
        ...target,
        condition: call(sign[1], target.condition.args[0], lit(+sign[2])),
      };
  }
  const constants = new Set([0, 1, 2, 3]);
  task.pairs.forEach(([x, y], i) => {
    if (typeof y === "number") {
      if (typeof x === "number") {
        constants.add(y - x);
        if (x) constants.add(y / x);
      }
      const v = f.actual[i];
      if (typeof v === "number") constants.add(y - v);
    }
  });
  function* edits(): Generator<[string, Expr]> {
    if (value) {
      if (f.error) yield ["Rebuild return syntax", value];
      yield* changes(value, [...constants].slice(0, 16));
    }
    yield ["Replace return subtree from verified plan", target];
  }
  for (const [reason, node] of edits()) {
    const program = {
      ...p,
      body: [...p.body.slice(0, -1), { do: "return" as const, value: node }],
    };
    const plan = { ...task.plan, program, ops: [...trace(node), "return"] };
    try {
      emitProgram(program);
    } catch {
      continue;
    }
    yield { plan, reason };
  }
}
