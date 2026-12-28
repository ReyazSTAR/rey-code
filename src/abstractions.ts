import { type Plan, type Pair, type Kind, show, kind } from "./ir";
import {
  type Program,
  type Statement,
  type Expr,
  emitProgram,
  call,
  ref,
  lit,
} from "./program";
import { trace } from "./enumerate";
import type { Task } from "./parser";

export type Pattern = {
  input: Plan["input"];
  ops: string[];
  ast: Program;
};
export type Abstraction = Pattern & {
  id: string;
  version: number;
  parameters: Program["params"];
  output: Kind;
  preconditions: string;
  provenance: { name: string; operations: string[]; constant: number }[];
  tests: Pair[];
  limitations: string;
  attempts: number;
  successes: number;
  cost: { without: number; with: number; operations: number };
};

// Only pure, bounded numeric programs can enter example search. Normalize
// binding names and try each numeric literal as a single typed hole.
function transform(
  p: Program,
  literal: (n: number) => Expr,
  binding?: number,
  onInput?: (id: string) => void,
): Program {
  const names = new Map(p.params.map(({ id }, i) => [id, "x" + i]));
  function visit(e: Expr): Expr {
    if ("ref" in e) {
      if (e.ref === "__slot" && binding !== undefined) return lit(binding);
      const id = names.get(e.ref);
      if (!id) throw Error("Unknown input");
      if (id.startsWith("x")) onInput?.(id);
      return ref(id);
    }
    if (
      "literal" in e &&
      typeof e.literal === "number" &&
      Math.abs(e.literal) <= 10000
    )
      return literal(e.literal);
    if ("condition" in e)
      return {
        condition: visit(e.condition),
        yes: visit(e.yes),
        no: visit(e.no),
      };
    if (
      "call" in e &&
      [
        "+",
        "-",
        "*",
        "<",
        ">",
        "===",
        "square",
        "double",
        "map+",
        "map-",
        "map*",
        "sum",
        "positive",
        "negative",
        "even",
        "odd",
        "distinct",
      ].includes(e.call)
    )
      return call(e.call, ...e.args.map(visit));
    throw Error("Unsupported expression");
  }
  function statement(s: Statement, nested = false): Statement {
    if (s.do === "return") return { do: "return", value: visit(s.value) };
    if (s.do === "set" && names.has(s.id))
      return { do: "set", id: names.get(s.id)!, value: visit(s.value) };
    if (!nested && (s.do === "let" || s.do === "const") && !names.has(s.id)) {
      const value = visit(s.value),
        id = "local" + names.size;
      names.set(s.id, id);
      return { do: s.do, id, value };
    }
    if (!nested && s.do === "if")
      return {
        do: "if",
        test: visit(s.test),
        body: s.body.map((b) => statement(b, true)),
      };
    if (
      !nested &&
      s.do === "for" &&
      !names.has(s.id) &&
      Number.isSafeInteger(s.start) &&
      Number.isSafeInteger(s.end) &&
      s.end >= s.start &&
      s.end - s.start < 32
    ) {
      const id = "index" + names.size;
      names.set(s.id, id);
      const body = s.body.map((b) => {
        if (b.do !== "set" || b.id === s.id) throw Error("Unsafe loop body");
        return statement(b, true);
      });
      names.delete(s.id);
      return { do: "for", id, start: s.start, end: s.end, body };
    }
    throw Error("Unsupported control flow");
  }
  return {
    name: "calculate",
    params: p.params.map(({ id, type }) => ({ id: names.get(id)!, type })),
    body: p.body.map((s) => statement(s)),
  };
}

export function patterns(plan: Plan) {
  const result: { pattern: Pattern; constant: number }[] = [];
  const p = plan.program;
  if (
    !p ||
    !p.params.length ||
    p.params.some(
      (a) =>
        a.type !== "number" &&
        !(a.type === "number[]" && p.params.length === 1),
    ) ||
    p.body.at(-1)?.do !== "return" ||
    plan.ops.length > 12
  )
    return result;
  try {
    emitProgram(p);
    let count = 0;
    const inputs = new Set<string>();
    transform(
      p,
      (n) => {
        count++;
        return lit(n);
      },
      undefined,
      (id) => inputs.add(id),
    );
    if (inputs.size !== p.params.length) return [];
    for (let slot = 0; slot < Math.min(count, 4); slot++) {
      let i = 0,
        constant = 0;
      const ast = transform(p, (n) => {
        if (i++ !== slot) return lit(n);
        constant = n;
        return ref("__slot");
      });
      result.push({
        pattern: { ast, ops: plan.ops, input: plan.input },
        constant,
      });
    }
  } catch {
    return [];
  }
  return result;
}
// Closed call subtrees may recur inside different outer programs. Keep
// their original input bindings and replay the parent before using a trace.
export function* fragments(source: Plan) {
  const p = source.program;
  if (!p || source.ops.length > 12) return;
  const whole = patterns(source);
  if (!whole.length) return;
  for (const match of whole) yield { ...match, plan: source };
  const end = p.body[0];
  if (p.body.length !== 1 || end.do !== "return" || !("call" in end.value))
    return;
  const queue = [...end.value.args];
  let count = 0;
  while (queue.length && count < 6) {
    const value = queue.shift()!;
    if (!("call" in value)) continue;
    count++;
    queue.push(...value.args);
    const plan: Plan = {
      input: source.input,
      ops: [...trace(value), "return"],
      program: { ...p, body: [{ do: "return", value }] },
    };
    for (const match of patterns(plan)) yield { ...match, plan };
  }
}
export const patternKey = ({ input, ops, ast }: Pattern) =>
  show([input, ops, ast]);
export function bind(pattern: Pattern, n: number): Plan {
  if (!Number.isFinite(n) || Math.abs(n) > 10000)
    throw Error("Invalid binding");
  const program = transform(pattern.ast, lit, n);
  emitProgram(program);
  return { program, ops: pattern.ops, input: pattern.input };
}

function* observations(task: Task) {
  for (const [x, y] of task.pairs) {
    if (typeof x === "number" && typeof y === "number") yield [x, y];
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length)
      for (let i = 0; i < Math.min(x.length, 4); i++)
        yield [x[i] as number, y[i] as number];
    if (Array.isArray(x) && typeof y === "number")
      for (const v of x.slice(0, 4)) yield [v as number, y];
  }
}
function guesses(task: Task, op: string) {
  const values = new Set<number>();
  let first: number[] | undefined;
  for (const [x, y] of observations(task)) {
    if (first && x !== first[0]) {
      const slope = (y - first[1]) / (x - first[0]);
      for (const v of [slope, y - slope * x])
        if (Number.isFinite(v) && Math.abs(v) <= 10000) values.add(v);
    }
    first ??= [x, y];
    for (const n of [
      op.endsWith("*") ? y / x : op.endsWith("-") ? x - y : y - x,
      y / x,
      y - x,
      x - y,
      y,
    ])
      if (Number.isFinite(n) && Math.abs(n) <= 10000) values.add(n);
    if (values.size >= 12) break;
  }
  return Array.from(values).slice(0, 12);
}
export function* applications(task: Task, rules: Abstraction[]) {
  const output = kind(task.pairs[0][1]);
  for (const rule of rules) {
    if (
      rule.output !== output ||
      rule.input !== task.input ||
      rule.ast.params.length !== (task.arity ?? 1)
    )
      continue;
    for (const n of guesses(task, rule.ops[0])) {
      try {
        const plan = bind(rule, n);
        yield { plan, id: rule.id, n };
      } catch {
        break;
      }
    }
  }
}

// Unassisted enumeration also has access to the underlying primitives.
export function* mappings(task: Task): Generator<Plan> {
  if (task.input !== "number[]" || !Array.isArray(task.pairs[0][1])) return;
  for (const op of ["map+", "map-", "map*"])
    for (const n of guesses(task, op))
      yield {
        input: "number[]",
        ops: [op, "return"],
        program: {
          name: "transform",
          params: [{ id: "numbers", type: "number[]" }],
          body: [{ do: "return", value: call(op, ref("numbers"), lit(n)) }],
        },
      };
}
