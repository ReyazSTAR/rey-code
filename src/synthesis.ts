import { trace } from "./enumerate";
import {
  graph,
  kind,
  show,
  resultValue,
  type Plan,
  type Kind,
  type Value,
} from "./ir";
import { ref, lit, call, signature, evaluate, type Expr } from "./program";
import { operations } from "./operations";
import type { Task } from "./parser";

export function measurements() {
  return {
    expanded: 0,
    equivalent: 0,
    refinements: [] as { ops: string[]; example: number }[],
  };
}
type Work = ReturnType<typeof measurements>;
function candidate(
  input: Kind,
  ops: string[],
  value: Expr,
  arity?: number,
): Plan {
  const params = arity
    ? Array.from({ length: arity }, (_, i) => ({
        id: "x" + i,
        type: "number" as const,
      }))
    : [{ id: "x", type: input }];
  return {
    input,
    ops: [...ops, "return"],
    program: { name: "calculate", params, body: [{ do: "return", value }] },
  };
}

// Partition the symbolic input domain on a comparison. Each path gets
// its own constraints. Failed witnesses refine the branch's active set.
function* branches({ input, pairs }: Task, work: Work) {
  if (
    input !== "number" ||
    pairs.length < 4 ||
    pairs.some(([, y]) => typeof y !== "number")
  )
    return;
  const x = ref("x");
  const thresholds = new Set([0, ...pairs.map(([v]) => v as number)]);
  const constants = new Set<number>();
  for (const [a, b] of pairs) {
    const v = a as number,
      y = b as number;
    for (const n of [y - v, y / v, y])
      if (Number.isFinite(n) && Math.abs(n) <= 10000) constants.add(n);
  }
  const terms = [x, call("square", x), call("-", lit(0), x)];
  for (const n of constants)
    terms.push(call("+", x, lit(n)), call("*", x, lit(n)));
  terms.push(...Array.from(constants, lit));
  const vectors = terms.map((t) => pairs.map(([v]) => evaluate(t, { x: v })));
  function fit(indices: number[]) {
    const active = [indices[0]];
    for (const [i, row] of vectors.entries()) {
      work.expanded++;
      if (active.some((j) => row[j] !== pairs[j][1])) continue;
      const miss = indices.find((j) => row[j] !== pairs[j][1]);
      if (miss === undefined) return terms[i];
      active.push(miss);
      if (work.refinements.length < 6)
        work.refinements.push({ ops: trace(terms[i]), example: miss + 1 });
    }
  }
  for (const threshold of thresholds)
    for (const op of ["<", ">"]) {
      const condition = call(op, x, lit(threshold));
      const left: number[] = [],
        right: number[] = [];
      pairs.forEach(([v], i) =>
        (evaluate(condition, { x: v }) ? left : right).push(i),
      );
      if (left.length < 2 || right.length < 2) continue;
      const yes = fit(left);
      if (!yes) continue;
      const no = fit(right);
      if (no && show(yes) !== show(no)) {
        yield candidate(input, [op, ...trace(yes), ...trace(no), "choose"], {
          condition,
          yes,
          no,
        });
        return;
      }
    }
}

// Infer the two seeds from base cases. Unify the next two equations
// with a bounded coefficient grammar before expanding the recursive sketch.
function* recurrences({ pairs, input }: Task, work: Work) {
  if (
    input !== "number" ||
    pairs.length < 5 ||
    pairs.some(([x, y]) => !Number.isSafeInteger(x) || !Number.isSafeInteger(y))
  )
    return;
  const rows = new Map(pairs);
  const [a, b, c, d] = [0, 1, 2, 3].map((i) => rows.get(i));
  if (
    typeof a !== "number" ||
    typeof b !== "number" ||
    typeof c !== "number" ||
    typeof d !== "number"
  )
    return;
  if (c - b === b - a && d - c === c - b) return;
  for (const p of [1, 2, -1, 0, 3, -2, -3])
    for (const q of [1, 2, -1, 0, 3, -2, -3]) {
      work.expanded++;
      if (p * b + q * a !== c || p * c + q * b !== d) continue;
      const value = call(
        "recurrence",
        ref("x"),
        lit(a),
        lit(b),
        lit(p),
        lit(q),
      );
      yield candidate(input, ["recurrence"], value);
    }
}

type State = { type: Kind; ops: string[]; value: Expr; outputs: Value[] };
// Forward evaluation stores one representative per observed vector.
// Backward reachability rejects prefixes that cannot fill the output hole.
export function* synthesize(
  task: Task,
  memory: Plan[],
  work: Work,
): Generator<Plan> {
  const { input, pairs, arity } = task;
  if (arity) {
    if (arity === 2) {
      const a = ref("x0"),
        b = ref("x1"),
        d = call("gcd", a, b);
      yield candidate(input, ["gcd"], d, 2);
      yield candidate(
        input,
        ["gcd", "commonMultiple"],
        call("commonMultiple", a, b, d),
        2,
      );
    }
    return;
  }
  if (input === "number") {
    yield* recurrences(task, work);
    yield* branches(task, work);
  }
  const target = kind(pairs.find(([, v]) => v !== null)?.[1] ?? null);
  if (input === "string" && target === "boolean") {
    for (const op of ["reverse", "uppercase"]) {
      const x = ref("x");
      yield candidate(
        input,
        [op, "sameText"],
        call("sameText", x, call(op, x)),
      );
    }
  }
  const edges = [...Object.keys(graph), ...Object.keys(operations)].filter(
    (op) => signature(op).inputs.length === 1,
  );
  const uses = new Map<string, number>();
  for (const p of memory)
    for (const op of p.ops) uses.set(op, (uses.get(op) ?? 0) + 1);
  edges.sort((a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0));
  const depth =
    input === "number[]" || input === "list" ? 5 : input === "string" ? 4 : 1;
  const reach = [new Set([target])];
  for (let i = 1; i <= depth; i++) {
    const next = new Set(reach[i - 1]);
    for (const op of edges) {
      const sig = signature(op);
      if (reach[i - 1].has(sig.type)) next.add(sig.inputs[0]);
    }
    reach.push(next);
  }
  const root: State = {
    type: input,
    ops: [],
    value: ref("x"),
    outputs: pairs.map(([v]) => v),
  };
  let frontier = [root];
  const seen = new Set([show([input, root.outputs])]);
  let bytes = 0,
    expanded = 0;
  for (let d = 1; d <= depth; d++) {
    const next: State[] = [];
    for (const state of frontier)
      for (const op of edges) {
        const sig = signature(op);
        if (sig.inputs[0] !== state.type || !reach[depth - d].has(sig.type))
          continue;
        if (++expanded > 1800) return;
        work.expanded++;
        let outputs: Value[];
        try {
          outputs = state.outputs.map((x) => sig.apply(x));
        } catch {
          continue;
        }
        const internal = sig.type === "histogram" || sig.type === "tokens";
        if (!internal && !outputs.every(resultValue)) continue;
        const key = show([
          sig.type,
          outputs.map((v) => (v instanceof Map ? [...v] : v)),
        ]);
        if (seen.has(key)) {
          work.equivalent++;
          continue;
        }
        bytes += key.length;
        if (bytes > 2000000) return;
        seen.add(key);
        const value = call(op, state.value),
          ops = [...state.ops, op];
        if (
          sig.type === target &&
          ops.some((o) => Object.hasOwn(operations, o))
        )
          yield candidate(input, ops, value);
        if (!outputs.includes(null) && next.length < 160)
          next.push({ type: sig.type, outputs, value, ops });
      }
    frontier = next;
  }
}
