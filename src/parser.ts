import {
  type Plan,
  type Kind,
  type Pair,
  graph,
  tree,
  interpret,
  valid,
  validList,
  resultValue,
  kind,
  show,
} from "./ir";
export type Task = {
  input: Kind;
  pairs: Pair[];
  plan?: Plan;
  analysis?: ReturnType<typeof analyze>;
  arity?: number;
};
export const fixtures: Partial<Record<Kind, Pair[number][]>> = {
  list: [[], [1, [2, 3]], [[[4]], [], 5]],
  "number[]": [
    [1, -2, 3, 4, -5],
    [-1, -2, -3],
    [0, 5, 10],
    [],
    [7],
    [-3, 2, 8, -1],
  ],
  number: [2, -3, 0, 7, 1.5, 12],
  string: ["hello", "Rey Code", "", "a", "🔥abc", "level"],
};
const dictionary: Record<string, string> = {
  doubles: "double",
  triples: "triple",
  squares: "square",
  reverses: "reverse",
  sums: "sum",
  total: "sum",
  add: "sum",
  largest: "max",
  maximum: "max",
  biggest: "max",
  smallest: "min",
  minimum: "min",
  counts: "count",
  numbers: "array",
  values: "array",
  list: "array",
  integers: "array",
  integer: "number",
  text: "string",
  upper: "uppercase",
  reversed: "reverse",
  incremented: "increment",
  decremented: "decrement",
};
function examples(s: string): Task {
  let pairs: Pair[];
  try {
    if (
      !/^\[\s*\[/.test(s) &&
      (s.includes("->") || s.includes("=>") || s.includes("→"))
    )
      pairs = s
        .split(/;|\n|,(?![^\[]*\])/)
        .filter((x) => x.trim())
        .map((line) => line.split(/->|=>|→/).map((x) => JSON.parse(x)) as Pair);
    else pairs = JSON.parse(s);
  } catch {
    throw Error(
      "Ambiguous examples. Use 2 → 4; 3 → 6 or JSON pairs like [[2,4],[3,6]].",
    );
  }
  if (
    !Array.isArray(pairs) ||
    !pairs.length ||
    pairs.length > 32 ||
    pairs.some(
      (p) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        (!valid(p[0]) && !validList(p[0])) ||
        !resultValue(p[1]) ||
        p[0] === null,
    )
  )
    throw Error(
      "Unsupported examples. Supply up to 32 pairs. Inputs may be numbers, strings, booleans or bounded lists.",
    );
  const input = pairs.some(([x]) => kind(x) === "list")
    ? "list"
    : kind(pairs[0][0]);
  if (
    pairs.some(([x]) =>
      input === "list" ? !Array.isArray(x) : kind(x) !== input,
    ) ||
    new Set(pairs.filter((p) => p[1] !== null).map((p) => kind(p[1]))).size > 1
  )
    throw Error("Unsupported mixed types.");
  const seen = new Map();
  for (const [x, y] of pairs) {
    if (seen.has(show(x)) && seen.get(show(x)) !== show(y))
      throw Error("Ambiguous examples. An input has conflicting outputs.");
    seen.set(show(x), show(y));
  }
  if (seen.size < 2)
    throw Error("Ambiguous examples. Give at least two distinct inputs.");
  return { input, pairs };
}
function legacy(raw: string, previous?: Plan): Task {
  if (raw.length > 12000) throw Error("Unsupported request size.");
  let s = raw.trim().replace(/^.*?\bexamples?\s*:\s*/i, "");
  if (/->|=>|→|^\[/.test(s)) return examples(s);
  if (/\bexamples?\b/i.test(s))
    throw Error(
      "Ambiguous request. Supply input/output examples like 2 → 4; 3 → 6.",
    );
  s = s
    .toLowerCase()
    .replace(
      /\b(double|square) each (positive|negative|even|odd) numbers?\b/g,
      "$2 array then $1 each number",
    )
    .replace(/\bmultipl(y|ies) (a |the )?number by (two|2)\b/g, "double number")
    .replace(/\bupper case\b/g, "uppercase")
    .replace(/[.,?!]/g, " ")
    .replace(/\b(and then|followed by)\b/g, "then")
    .replace(/\b(add up|sum up)\b/g, "sum")
    .replace(/\b(checks?|tests?|determines?)\s+(whether|if)?/g, " ");
  const tokens = s
    .split(/\s+/)
    .filter(
      (w) =>
        w &&
        !/^(please|create|make|build|generate|write|javascript|js|a|an|the|function|that|which|all|of|in|from|to|is|find|finds|return|returns|only|keep|filter|whether|it|result|for|its|given|and)$/.test(
          w,
        ),
    )
    .map((w) => (Object.hasOwn(dictionary, w) ? dictionary[w] : w));
  if (tokens.length > 100) throw Error("Unsupported request length.");
  if (!tokens.length)
    throw Error("Ambiguous request. Specify an operation and input.");
  let input: Kind | undefined,
    ops: string[] = [];
  if (tokens[0] === "then") {
    if (!previous)
      throw Error("Ambiguous request. Start with a function first.");
    tokens.shift();
    input = previous.input;
    ops = [...previous.ops];
  }
  // Command := Expr ("then" Expr)*. Expr := Unary Expr | Aggregate Array | Atom.
  function expr(): string[] {
    let w = tokens.shift();
    if (!w || w === "then")
      throw Error("Ambiguous request. Which operation should I apply?");
    if (w === "number" && ["even", "odd"].includes(tokens[0]))
      w = tokens.shift()!;
    if (["even", "odd"].includes(w) && tokens[0] !== "array")
      w = w === "even" ? "isEven" : "isOdd";
    if (
      (w === "double" || w === "square") &&
      (tokens[0] === "each" || tokens[0] === "array")
    ) {
      if (tokens[0] === "each") tokens.shift();
      w += "Each";
    }
    if (w === "number" || w === "array" || w === "string")
      throw Error("Ambiguous request. Specify an operation on the " + w + ".");
    if (!Object.hasOwn(graph, w))
      throw Error(
        "Unsupported word “" +
          w +
          "”. Try a listed example or input/output pairs.",
      );
    const e = graph[w];
    if (
      e.from !== "number[]" &&
      tokens.length &&
      !["number", "string", "then"].includes(tokens[0])
    )
      return [...expr(), w];
    const parts: string[] = [];
    if (e.from === "number[]") {
      while (
        [
          "positive",
          "negative",
          "even",
          "odd",
          "doubleEach",
          "squareEach",
        ].includes(tokens[0])
      )
        parts.push(tokens.shift()!);
      if (tokens[0] === "number") tokens.shift();
      while (tokens[0] === "array") tokens.shift();
    } else if (tokens[0] === "number" || tokens[0] === "string") {
      if (tokens.shift() !== e.from)
        throw Error("Unsupported input type for " + w);
    }
    input ??= e.from;
    return [...parts, w];
  }
  do {
    ops.push(...expr());
    if (!tokens.length) break;
    if (tokens.shift() !== "then")
      throw Error(
        "Unsupported or ambiguous phrasing. Separate operations with “then”.",
      );
  } while (true);
  if (ops.length > 12)
    throw Error("Unsupported depth. Use at most 12 operations.");
  const plan = { input: input!, ops };
  tree(plan);
  if (!fixtures[input!]) throw Error("Unsupported continuation type.");
  const pairs = fixtures[input!]!.map((x) => [x, interpret(plan, x)] as Pair);
  if (pairs.some((p) => !valid(p[1])))
    throw Error("Unsupported result size or numeric overflow.");
  return { input: input!, plan, pairs };
}
import { analyze } from "./language";
import { planRequest } from "./planner";
export function parse(
  raw: string,
  previous?: Plan,
  learned: Record<string, string> = {},
): Task {
  if (raw.length > 12000) throw Error("Unsupported request size.");
  const multi = raw.match(
    /^(?:multiple inputs?|inputs?|multi|arguments)\s*:\s*(.+)$/is,
  );
  if (multi) {
    const task = examples(multi[1]),
      first = task.pairs[0][0];
    if (
      task.input !== "number[]" ||
      !Array.isArray(first) ||
      first.length < 2 ||
      first.length > 6 ||
      task.pairs.some(
        ([x, y]) =>
          !Array.isArray(x) ||
          x.length !== first.length ||
          typeof y !== "number",
      )
    )
      throw Error("Unsupported tuple examples");
    return { ...task, arity: first.length };
  }
  if (
    /^(?:\[|examples?\s*:)/i.test(raw.trim()) ||
    (/->|=>|→/.test(raw) &&
      !/^.*\b(?:say|says|return|returns|print)\s+["']/i.test(raw))
  )
    return legacy(raw, previous);
  const analysis = analyze(raw, learned);
  const options = analysis.alternatives.find((o) => o.length > 1);
  if (options)
    throw Error(
      "Ambiguous spelling. Did you mean " + options.join(" or ") + "?",
    );
  return { ...planRequest(analysis.text, previous, legacy), analysis };
}
