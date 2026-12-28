import {
  type Expr,
  type Program,
  type Statement,
  ref,
  lit,
  call,
  signature,
  identifier,
} from "./program";
import { graph, type Plan, kind } from "./ir";

export function dependencies(plan: Plan) {
  const nodes: {
    id: number;
    action: string;
    type: string;
    requires: number[];
  }[] = [];
  function node(action: string, type: string, requires: number[] = []) {
    const id = nodes.length;
    nodes.push({ id, action, type, requires });
    return id;
  }
  const bindings = new Map<string, number>();
  function expr(e: Expr): number {
    if ("literal" in e) return node(JSON.stringify(e.literal), kind(e.literal));
    if ("ref" in e) return bindings.get(e.ref) ?? node(e.ref, "local");
    if ("condition" in e)
      return node("choose", "branch", [
        expr(e.condition),
        expr(e.yes),
        expr(e.no),
      ]);
    if ("array" in e) return node("array", "number[]", e.array.map(expr));
    if ("object" in e)
      return node("object", "object", Object.values(e.object).map(expr));
    return node(
      graph[e.call]?.description ?? e.call,
      signature(e.call).type,
      e.args.map(expr),
    );
  }
  function walk(body: Statement[], parents: number[]) {
    for (const s of body) {
      if ("value" in s) {
        const id = node(
          s.do === "helper" ? s.id + " = " + s.name : s.do,
          "statement",
          [...parents, expr(s.value)],
        );
        if ("id" in s) bindings.set(s.id, id);
      } else {
        const id =
          s.do === "for"
            ? node(
                "for " + s.id + " from " + s.start + " to " + s.end,
                "loop",
                parents,
              )
            : node(s.do, "control", [...parents, expr(s.test)]);
        if (s.do === "for") bindings.set(s.id, id);
        walk(s.body, [id]);
      }
    }
  }
  if (plan.program) {
    for (const p of plan.program.params) bindings.set(p.id, node(p.id, p.type));
    walk(plan.program.body, []);
  } else {
    let prev = node("input", plan.input);
    for (const op of plan.ops)
      prev = node(graph[op].description, graph[op].to, [prev]);
  }
  return nodes;
}

// Expr := Atom {binary Atom}, Atom := parameter | number | prefix Atom.
export function formula(text: string, name: string): Program | undefined {
  const m = text.match(
    /^(?:with|taking) (?:parameters? )?([\w$ ]+?) (?:that )?return (.+)$/,
  );
  if (!m) return;
  const ids = m[1]
    .split(" ")
    .filter((x) => x !== "and")
    .map(identifier);
  if (ids.length > 6 || new Set(ids).size !== ids.length)
    throw Error("Unsupported parameters");
  return {
    name,
    params: ids.map((id) => ({ id, type: "number" })),
    body: [{ do: "return", value: arithmeticExpression(m[2], ids) }],
  };
}

export function arithmeticExpression(text: string, ids: string[]): Expr {
  const tokens = text
    .replace(/multiplied by/g, "times")
    .replace(/divided by/g, "/")
    .split(" ");
  const binary = new Map(
    Object.entries({
      plus: "+",
      add: "+",
      minus: "-",
      times: "*",
      multiply: "*",
      "+": "+",
      "-": "-",
      "*": "*",
      "/": "/",
      ">": ">",
      "<": "<",
    }),
  );
  let pos = 0;
  function read(min = 0): Expr {
    const w = tokens[pos++];
    let e: Expr;
    if (ids.includes(w)) e = ref(w);
    else if (/^-?\d+(?:\.\d+)?$/.test(w)) e = lit(Number(w));
    else if (
      ["double", "square", "triple", "increment", "decrement"].includes(w)
    )
      e = call(w, read(4));
    else throw Error("Unsupported operand " + w);
    while (pos < tokens.length) {
      const op = binary.get(tokens[pos]);
      if (!op) throw Error("Unsupported operator " + tokens[pos]);
      const precedence = "*/".includes(op) ? 3 : "+-".includes(op) ? 2 : 1;
      if (precedence < min) break;
      pos++;
      e = call(op, e, read(precedence + 1));
    }
    return e;
  }
  return read();
}
