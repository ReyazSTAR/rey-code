import { arithmeticExpression } from "./goals";
import {
  identifier,
  ref,
  type Expr,
  type Program,
  type Statement,
} from "./program";

const helperName = (id: string) => "calc" + id[0].toUpperCase() + id.slice(1);
function helper(id: string, value: Expr): Statement {
  const name = identifier(helperName(id));
  return { do: "helper", name, id, value };
}

// Named stages can be declared in any order. Only reachable stages belong
// in the entry point, and shared dependencies must execute exactly once.
export function namedStages(text: string, name: string): Program | undefined {
  const header = text.match(
    /^(?:with|taking) parameters? ([\w$ ]+?) (?:that )?(?=(?:calculate|compute) )/,
  );
  if (!header) return;
  const inputs = header[1]
    .split(" ")
    .filter((x) => x !== "and")
    .map(identifier);
  if (
    !inputs.length ||
    inputs.length > 6 ||
    new Set(inputs).size !== inputs.length
  )
    throw Error("Unsupported or duplicate parameters");
  const clauses = text.slice(header[0].length).split(/ (?:and )?then /);
  const result = clauses.pop()?.match(/^return (.+)$/);
  if (!result)
    throw Error("Finish the calculation with “then return” and a result.");
  const definitions = new Map<string, string>();
  for (const clause of clauses) {
    const match = clause.match(/^(?:calculate|compute) ([\w$]+) as (.+)$/);
    if (!match)
      throw Error("Use “calculate subtotal as qty times price” for each step.");
    const id = identifier(match[1]);
    if (inputs.includes(id) || definitions.has(id))
      throw Error("Duplicate stage " + id);
    definitions.set(id, match[2]);
  }
  const ids = [...inputs, ...definitions.keys()];
  const body: Statement[] = [];
  const done = new Set(inputs),
    active = new Set<string>();
  function resolve(e: Expr) {
    if ("call" in e) e.args.forEach(resolve);
    if (!("ref" in e) || done.has(e.ref)) return;
    const id = e.ref;
    if (active.has(id)) throw Error("Circular dependency involving " + id);
    active.add(id);
    const value = arithmeticExpression(definitions.get(id)!, ids);
    resolve(value);
    body.push(helper(id, value));
    active.delete(id);
    done.add(id);
  }
  const value = arithmeticExpression(result[1], ids);
  resolve(value);
  for (const id of definitions.keys())
    if (!done.has(id)) throw Error("Unused stage " + id);
  body.push({ do: "return", value });
  return { name, params: inputs.map((id) => ({ id, type: "number" })), body };
}

// Extract repeated subexpressions once. Keep the final operation in the
// public function and leave short expressions and control flow intact.
export function decompose(p: Program): Program {
  const end = p.body[0];
  if (p.body.length !== 1 || end.do !== "return" || !("call" in end.value))
    return p;
  const body: Statement[] = [];
  const seen = new Map<string, Expr>();
  const used = new Set([p.name, ...p.params.map((a) => a.id)]);
  const labels = new Map(
    Object.entries({
      "+": "sum",
      "-": "difference",
      "*": "product",
      "/": "quotient",
      ">": "greater",
      "<": "less",
    }),
  );
  let calls = 0;
  function extract(e: Expr): Expr {
    if (!("call" in e)) return e;
    calls++;
    const key = JSON.stringify(e);
    const prior = seen.get(key);
    if (prior) return prior;
    const value = { ...e, args: e.args.map(extract) };
    const base = (labels.get(e.call) ?? e.call) + "Result";
    let id = base,
      suffix = 2;
    while (used.has(id) || used.has(helperName(id))) id = base + suffix++;
    used.add(id);
    body.push(helper(id, value));
    const output = ref(id);
    seen.set(key, output);
    return output;
  }
  const value = { ...end.value, args: end.value.args.map(extract) };
  if (calls < 2 || body.length + calls + 2 > 32) return p;
  return { ...p, body: [...body, { do: "return", value }] };
}
