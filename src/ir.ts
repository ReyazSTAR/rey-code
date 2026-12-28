import { type Program, emitProgram, executeProgram } from "./program";
export type List = (number | string | boolean | null | List)[];
export type Value =
  | number
  | string
  | boolean
  | number[]
  | List
  | Record<string, number | number[]>
  | null;
export type Kind =
  | "tokens"
  | "histogram"
  | "list"
  | "record"
  | "number"
  | "number[]"
  | "string"
  | "boolean"
  | "null";
export type Pair = [Value, Value];
export const kind = (x: Value): Kind =>
  x === null
    ? "null"
    : Array.isArray(x)
      ? x.every(Number.isFinite)
        ? "number[]"
        : "list"
      : typeof x === "object"
        ? "record"
        : (typeof x as Kind);
export const valid = (x: unknown): x is Value =>
  x === null ||
  typeof x === "boolean" ||
  Number.isFinite(x) ||
  (typeof x === "string" && x.length <= 2048) ||
  (Array.isArray(x) && x.length <= 512 && x.every(Number.isFinite));
export function validList(x: unknown): x is List {
  let fuel = 512;
  function visit(a: unknown, depth: number): boolean {
    return (
      Array.isArray(a) &&
      depth <= 16 &&
      a.length <= fuel &&
      a.every(
        (v) =>
          --fuel >= 0 && (Array.isArray(v) ? visit(v, depth + 1) : valid(v)),
      )
    );
  }
  return visit(x, 0);
}
export function resultValue(x: unknown): x is Value {
  if (valid(x)) return true;
  if (
    !x ||
    typeof x !== "object" ||
    Array.isArray(x) ||
    Object.getPrototypeOf(x) !== Object.prototype
  )
    return false;
  const entries = Object.entries(x);
  return (
    entries.length <= 2048 &&
    entries.every(
      ([k, v]) =>
        k.length <= 8 && (Number.isFinite(v) || (Array.isArray(v) && valid(v))),
    )
  );
}
export const show = (x: unknown) => JSON.stringify(x);
export type Edge = {
  from: Kind;
  to: Kind;
  apply: (x: any) => Value;
  emit: (x: string) => string;
  description: string;
};
const numeric = (
  apply: (n: number) => number,
  js: string,
  description: string,
): Edge => ({
  from: "number",
  to: "number",
  apply,
  emit: (x) => "(" + x + " " + js + ")",
  description,
});
const array = (
  apply: (a: number[]) => Value,
  js: string,
  description: string,
  to: Kind = "number[]",
): Edge => ({
  from: "number[]",
  to,
  apply,
  emit: (x) => x + "\n    ." + js,
  description,
});
export const graph: Record<string, Edge> = {
  double: numeric((n) => n + n, "* 2", "double the number"),
  triple: numeric((n) => n * 3, "* 3", "triple the number"),
  square: numeric((n) => n * n, "** 2", "square the number"),
  increment: numeric((n) => n + 1, "+ 1", "add one"),
  decrement: numeric((n) => n - 1, "- 1", "subtract one"),
  isEven: {
    from: "number",
    to: "boolean",
    apply: (n) => Number.isInteger(n / 2),
    emit: (x) => x + " % 2 === 0",
    description: "check whether the number is even",
  },
  isOdd: {
    from: "number",
    to: "boolean",
    apply: (n) => Number.isInteger(n) && n % 2 !== 0,
    emit: (x) => "Math.abs(" + x + " % 2) === 1",
    description: "check whether the number is odd",
  },
  reverse: {
    from: "string",
    to: "string",
    apply: (s: string) => Array.from(s).reduce((r, c) => c + r, ""),
    emit: (x) => "Array.from(" + x + ').reverse().join("")',
    description: "reverse the string",
  },
  uppercase: {
    from: "string",
    to: "string",
    apply: (s) => s.toUpperCase(),
    emit: (x) => x + ".toUpperCase()",
    description: "convert to uppercase",
  },
  length: {
    from: "string",
    to: "number",
    apply: (s) => s.length,
    emit: (x) => x + ".length",
    description: "count UTF-16 units",
  },
  distinct: array(
    (a) => [...new Set(a)],
    "filter((v,i,a) => a.indexOf(v) === i)",
    "remove duplicates",
  ),
  descending: array(
    (a) => [...a].sort((x, y) => y - x),
    "slice().sort((a,b) => b-a)",
    "sort descending",
  ),
  ascending: array(
    (a) => [...a].sort((x, y) => x - y),
    "slice().sort((a,b) => a-b)",
    "sort ascending",
  ),
  positive: array(
    (a) => a.filter((n) => n > 0),
    "filter(n => n > 0)",
    "keep positive numbers",
  ),
  negative: array(
    (a) => a.filter((n) => n < 0),
    "filter(n => n < 0)",
    "keep negative numbers",
  ),
  even: array(
    (a) => a.filter((n) => Number.isInteger(n / 2)),
    "filter(n => n % 2 === 0)",
    "keep even numbers",
  ),
  odd: array(
    (a) => a.filter((n) => Number.isInteger(n) && n % 2 !== 0),
    "filter(n => Math.abs(n % 2) === 1)",
    "keep odd numbers",
  ),
  doubleEach: array(
    (a) => a.map((n) => n + n),
    "map(n => n * 2)",
    "double each number",
  ),
  squareEach: array(
    (a) => a.map((n) => n * n),
    "map(n => n ** 2)",
    "square each number",
  ),
  sum: array(
    (a) => {
      let total = 0;
      for (const n of a) total += n;
      return total;
    },
    "reduce((sum, n) => sum + n, 0)",
    "sum the numbers",
    "number",
  ),
  count: array((a) => a.length, "length", "count the numbers", "number"),
  ...Object.fromEntries(
    ["max", "min"].map((op, i) => [
      op,
      {
        from: "number[]",
        to: "number",
        apply: (a: number[]) =>
          a.length ? (i ? Math.min : Math.max)(...a) : null,
        emit: (x: string) =>
          x +
          "\n    .reduce((best, n) => best === null ? n : Math." +
          op +
          "(best, n), null)",
        description: "find the " + (i ? "smallest" : "largest") + " number",
      },
    ]),
  ),
};
export type Plan = { input: Kind; ops: string[]; program?: Program };
export type Node = { type: Kind; op?: string; child?: Node; nullable: boolean };
export function tree(p: Plan) {
  let t: Node = { type: p.input, nullable: false };
  for (const op of p.ops) {
    const e = graph[op];
    if (!Object.hasOwn(graph, op) || e.from !== t.type)
      throw Error("Unsupported combination at " + op);
    t = {
      type: e.to,
      op,
      child: t,
      nullable: t.nullable || op === "max" || op === "min",
    };
  }
  return t;
}
export function interpret(p: Plan, v: Value) {
  if (p.program) return executeProgram(p.program, v) as Value;
  for (const op of p.ops) if (v !== null) v = graph[op].apply(v);
  return v;
}
export const nameOf = (p: Plan) =>
  p.program?.name ??
  ([...p.ops]
    .reverse()
    .map((x, i) => (i ? x[0].toUpperCase() + x.slice(1) : x))
    .join("") ||
    "identity");
export interface Backend {
  generate(p: Plan, sample: Pair): string;
}
export const javascript: Backend = {
  generate(p, [input, output]) {
    if (p.program) return emitProgram(p.program);
    const root = tree(p),
      name = nameOf(p),
      arg =
        p.input === "number[]"
          ? "numbers"
          : p.input === "string"
            ? "text"
            : "value";
    const lines: string[] = [];
    function emit(t: Node): string {
      if (!t.child || !t.op) return arg;
      let x = emit(t.child);
      if (t.child.nullable) {
        const id = "result" + lines.length;
        lines.push(
          "  const " + id + " = " + x + ";",
          "  if (" + id + " === null) return null;",
        );
        x = id;
      }
      return graph[t.op].emit(x);
    }
    const expr = emit(root);
    const desc =
      p.ops.map((op) => graph[op].description).join(", then ") ||
      "return the input";
    return [
      "/**",
      " * " + desc[0].toUpperCase() + desc.slice(1) + ".",
      " * @param {" + p.input + "} " + arg,
      " * @returns {" + root.type + (root.nullable ? " | null" : "") + "}",
      " */",
      "function " + name + "(" + arg + ") {",
      ...lines,
      "  return " + expr + ";",
      "}",
      "",
      "// Example",
      name +
        "(" +
        show(input) +
        "); // " +
        show(output).replace(/[\u2028\u2029]/g, " "),
    ].join("\n");
  },
};
