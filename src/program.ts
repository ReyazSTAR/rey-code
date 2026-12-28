import { operations } from "./operations";
import { graph, show, valid, kind, type Kind, type Value } from "./ir";
export type Expr =
  | { literal: Value }
  | { ref: string }
  | { call: string; args: Expr[] }
  | { object: Record<string, Expr> }
  | { array: Expr[] }
  | { condition: Expr; yes: Expr; no: Expr };
export type Statement =
  | { do: "return"; value: Expr }
  | { do: "helper"; id: string; name: string; value: Expr }
  | { do: "print"; value: Expr }
  | { do: "let" | "const" | "set"; id: string; value: Expr }
  | { do: "if" | "while"; test: Expr; body: Statement[] }
  | { do: "for"; id: string; start: number; end: number; body: Statement[] };
export type Program = {
  name: string;
  params: { id: string; type: Kind }[];
  body: Statement[];
  compact?: boolean;
};
export const ref = (ref: string): Expr => ({ ref });
export const lit = (literal: Value): Expr => ({ literal });
export const call = (call: string, ...args: Expr[]): Expr => ({ call, args });
export function identifier(s: string) {
  if (
    !/^[a-zA-Z_$][\w$]{0,39}$/.test(s) ||
    /^(arguments|eval|console|Math|Object|Number|Array|Set|Map|RangeError|TypeError|String|undefined|NaN|Infinity|await|yield|constructor|result\d+|__.*)$/.test(
      s,
    )
  )
    throw Error("Unsupported identifier");
  try {
    new Function('"use strict"; let ' + s + ";");
  } catch {
    throw Error("Unsupported reserved name");
  }
  return s;
}
type Op = {
  inputs: Kind[];
  type: Kind;
  apply: (...a: any[]) => any;
  emit: (...a: string[]) => string;
};
const ops: Record<string, Op> = { ...operations };
for (const [name, fn] of Object.entries({
  "+": (x: number, y: number) => x + y,
  "-": (x: number, y: number) => x - y,
  "*": (x: number, y: number) => x * y,
  "/": (x: number, y: number) => x / y,
  ">": (x: number, y: number) => x > y,
  "<": (x: number, y: number) => x < y,
  "===": (x: number, y: number) => x === y,
  "&&": (x: boolean, y: boolean) => x && y,
  "||": (x: boolean, y: boolean) => x || y,
  concat: (x: string, y: string) => x + y,
})) {
  const t =
    name === "concat"
      ? "string"
      : ["&&", "||"].includes(name)
        ? "boolean"
        : "number";
  ops[name] = {
    inputs: [t, t],
    type: ["+", "-", "*", "/", "concat"].includes(name) ? t : "boolean",
    apply: fn,
    emit: (x, y) =>
      "(" + x + " " + (name === "concat" ? "+" : name) + " " + y + ")",
  };
}
for (const op of ["+", "-", "*"]) {
  ops["map" + op] = {
    inputs: ["number[]", "number"],
    type: "number[]",
    apply: (xs: number[], n: number) => xs.map((x) => ops[op].apply(x, n)),
    emit: (xs, n) => xs + ".map(item => item " + op + " " + n + ")",
  };
}
ops.repeat = {
  inputs: ["string", "number"],
  type: "string",
  apply: (x, n) => x.repeat(n),
  emit: (x, n) => x + ".repeat(" + n + ")",
};
ops.at = {
  inputs: ["number[]", "number"],
  type: "number",
  apply: (x, n) => x[n] ?? null,
  emit: (x, n) => "(" + x + "[" + n + "] ?? null)",
};
ops.empty = {
  inputs: ["number[]"],
  type: "boolean",
  apply: (x) => !x.length,
  emit: (x) => x + ".length === 0",
};
for (const type of ["number", "number[]", "string", "boolean"] as Kind[]) {
  const check =
    type === "number[]"
      ? "Array.isArray"
      : type === "number"
        ? "Number.isFinite"
        : "";
  ops["invalid" + type] = {
    inputs: [type],
    type: "boolean",
    apply: (x) =>
      type === "number[]"
        ? !(Array.isArray(x) && x.every(Number.isFinite))
        : type === "number"
          ? !Number.isFinite(x)
          : typeof x !== type,
    emit: (x) =>
      check
        ? "!" +
          check +
          "(" +
          x +
          ")" +
          (type === "number[]" ? " || !" + x + ".every(Number.isFinite)" : "")
        : "typeof " + x + " !== " + show(type),
  };
}
export function signature(s: string): Op {
  if (Object.hasOwn(graph, s)) {
    const edge = graph[s];
    return {
      inputs: [edge.from],
      type: edge.to,
      apply: edge.apply,
      emit: edge.emit,
    };
  }
  if (!Object.hasOwn(ops, s)) throw Error("Unsupported primitive " + s);
  return ops[s];
}
export function evaluate(expr: Expr, env: Record<string, any>): any {
  if ("literal" in expr) return expr.literal;
  if ("ref" in expr) return env[expr.ref];
  if ("array" in expr) return expr.array.map((v) => evaluate(v, env));
  if ("object" in expr)
    return Object.fromEntries(
      Object.entries(expr.object).map(([k, v]) => [k, evaluate(v, env)]),
    );
  if ("condition" in expr)
    return evaluate(evaluate(expr.condition, env) ? expr.yes : expr.no, env);
  const args = expr.args.map((v) => evaluate(v, env));
  if (
    expr.call === "repeat" &&
    (args[1] > 512 || args[0].length * args[1] > 2048)
  )
    throw Error("Unsupported repeat size");
  return signature(expr.call).apply(...args);
}
export const argsFor = (p: Program, x: Value) =>
  p.params.length === 0 ? [] : p.params.length === 1 ? [x] : (x as number[]);
export function executeProgram(p: Program, x: Value) {
  const env = Object.create(null),
    logs: Value[] = [],
    args = argsFor(p, x);
  p.params.forEach(({ id }, i) => (env[id] = args[i]));
  let fuel = 4096;
  function block(body: Statement[]): any {
    if (--fuel < 0) throw Error("Loop budget reached");
    for (const s of body) {
      if ("value" in s) {
        const v = evaluate(s.value, env);
        if (s.do === "return") return { v };
        if (s.do === "print") logs.push(v);
        else env[s.id] = v;
      } else if (s.do === "for") {
        for (let i = s.start; i <= s.end; i++) {
          env[s.id] = i;
          const r = block(s.body);
          if (r) return r;
        }
      } else
        while (evaluate(s.test, env)) {
          const r = block(s.body);
          if (r) return r;
          if (s.do === "if") break;
        }
    }
  }
  const result = block(p.body);
  return result ? result.v : logs.length === 1 ? logs[0] : logs;
}
export function emitProgram(p: Program) {
  const helpers: string[] = [];
  const reserved = new Set([p.name, ...p.params.map((a) => a.id)]);
  for (const s of p.body) if ("id" in s) reserved.add(s.id);
  const references = new Set<string>();
  const types = new Map<string, string>(),
    inferred = new Map<Expr, string>(),
    constants = new Set<string>();
  const params = p.params.map(({ id, type }) => {
    if (types.has(id)) throw Error("Duplicate parameter");
    types.set(identifier(id), type);
    return id;
  });
  function expr(e: Expr, expected?: string): string {
    let type: string, code: string;
    if ("literal" in e) {
      if (!valid(e.literal)) throw Error("Unsupported literal");
      type = kind(e.literal);
      code = show(e.literal);
    } else if ("ref" in e) {
      code = identifier(e.ref);
      references.add(code);
      type = types.get(code) ?? "unknown";
      if (type === "unknown") throw Error("Unknown reference");
    } else if ("condition" in e) {
      type = expected ?? "union";
      code =
        "(" +
        expr(e.condition, "boolean") +
        " ? " +
        expr(e.yes, expected) +
        " : " +
        expr(e.no, expected) +
        ")";
    } else if ("array" in e) {
      type = "number[]";
      code = "[" + e.array.map((v) => expr(v, "number")).join(", ") + "]";
    } else if ("object" in e) {
      type = "object";
      code =
        "({" +
        Object.entries(e.object)
          .map(([k, v]) => "[" + show(k) + "]: " + expr(v))
          .join(", ") +
        "})";
    } else {
      const op = signature(e.call);
      if (op.inputs.length !== e.args.length) throw Error("Unsupported arity");
      type = op.type;
      code = op.emit(...e.args.map((v, i) => expr(v, op.inputs[i])));
    }
    if (expected && expected !== type)
      throw Error("Unsupported type. Expected " + expected + ", found " + type);
    inferred.set(e, type);
    return code;
  }
  function block(body: Statement[], pad: string): string {
    return body
      .map((s) => {
        if ("value" in s) {
          references.clear();
          let v = expr(s.value);
          if (s.do === "helper") {
            const name = identifier(s.name);
            if (reserved.has(name))
              throw Error("Duplicate helper name " + name);
            reserved.add(name);
            const args = [...references].join(", ");
            helpers.push(
              "function " + name + "(" + args + ") {\n  return " + v + ";\n}",
            );
            v = name + "(" + args + ")";
          }
          if (s.do === "return") return pad + "return " + v + ";";
          if (s.do === "print") return pad + "console.log(" + v + ");";
          const id = identifier(s.id);
          if (s.do === "set") {
            if (constants.has(id) || types.get(id) !== inferred.get(s.value))
              throw Error("Unsupported assignment");
          } else {
            if (types.has(id)) throw Error("Duplicate declaration");
            types.set(id, inferred.get(s.value)!);
            if (s.do === "const" || s.do === "helper") constants.add(id);
          }
          return (
            pad +
            (s.do === "set" ? "" : s.do === "helper" ? "const " : s.do + " ") +
            id +
            " = " +
            v +
            ";"
          );
        }
        let head: string;
        if (s.do === "for") {
          if (
            !Number.isSafeInteger(s.start) ||
            !Number.isSafeInteger(s.end) ||
            s.end - s.start >= 512
          )
            throw Error("Unsupported range");
          const id = identifier(s.id);
          types.set(id, "number");
          head =
            "for (let " +
            id +
            " = " +
            s.start +
            "; " +
            id +
            " <= " +
            s.end +
            "; " +
            id +
            "++)";
        } else
          head =
            s.do +
            " (" +
            (s.do === "while" ? "--__fuel > 0 && (" : "") +
            expr(s.test, "boolean") +
            (s.do === "while" ? ")" : "") +
            ")";
        return (
          pad + head + " {\n" + block(s.body, pad + "  ") + "\n" + pad + "}"
        );
      })
      .join("\n");
  }
  const code = block(p.body, "  "),
    name = identifier(p.name);
  if (p.compact && p.body.length === 1 && p.body[0].do === "return")
    return (
      "const " +
      name +
      " = (" +
      params.join(", ") +
      ") => " +
      expr(p.body[0].value) +
      ";"
    );
  return (
    helpers.map((h) => h + "\n\n").join("") +
    "function " +
    name +
    "(" +
    params.join(", ") +
    ") {\n" +
    (code.includes("--__fuel") ? "  let __fuel = 4097;\n" : "") +
    code +
    "\n}"
  );
}
