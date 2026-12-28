import { algorithm } from "./algorithms";
import { decompose, namedStages } from "./decompose";
import { formula } from "./goals";
import {
  type Plan,
  type Kind,
  type Pair,
  type Value,
  interpret,
  valid,
  resultValue,
  nameOf,
} from "./ir";
import {
  call,
  lit,
  ref,
  emitProgram,
  identifier,
  type Expr,
  type Program,
  type Statement,
} from "./program";
import { fixtures, type Task } from "./parser";

export function programTask(program: Program, inputs?: Value[]): Task {
  emitProgram(program);
  const { params, body } = program,
    input = params.length > 1 ? "number[]" : (params[0]?.type ?? "null");
  const ops: string[] = [];
  function visit(e: Expr) {
    if ("call" in e) {
      e.args.forEach(visit);
      ops.push(e.call);
    }
    if ("condition" in e) {
      visit(e.condition);
      visit(e.yes);
      visit(e.no);
      ops.push("choose");
    }
  }
  function walk(block: Statement[]) {
    for (const s of block) {
      if ("value" in s) visit(s.value);
      else {
        if ("test" in s) visit(s.test);
        walk(s.body);
      }
      ops.push(s.do);
    }
  }
  walk(body);
  if (ops.length > 32 || params.length > 6)
    throw Error("Unsupported program size");
  const plan = { program, input, ops };
  inputs ??=
    params.length > 1
      ? fixtures.number!.map((_, i, a) =>
          params.map((_, j) => a[(i + j) % a.length] as number),
        )
      : (fixtures[input] ?? [null]);
  const pairs = inputs.map((x) => [x, interpret(plan, x)] as Pair);
  if (pairs.some(([, v]) => !resultValue(v)))
    throw Error("Unsupported output size");
  return { plan, input, pairs };
}
export function expand(p: Plan): Program {
  if (p.program) return structuredClone(p.program);
  const id =
    p.input === "number[]"
      ? "numbers"
      : p.input === "string"
        ? "text"
        : "value";
  let value = ref(id);
  for (const [i, o] of p.ops.entries()) {
    value = call(o, value);
    if ((o === "max" || o === "min") && i < p.ops.length - 1)
      throw Error("Unsupported edit after nullable reduction");
  }
  return {
    name: nameOf(p),
    params: [{ id, type: p.input }],
    body: [{ do: "return", value }],
  };
}
const counts = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const count = (s: string) => (/^\d+$/.test(s) ? Number(s) : counts.indexOf(s));
export function planRequest(
  text: string,
  previous: Plan | undefined,
  legacy: (s: string, p?: Plan) => Task,
): Task {
  let s = text.replace(/^(?:please |could you |can you |kindly )+/, "");
  const header = s.match(
    /^(?:(?:create|write|make|build|generate) )?(?:a )?(?:javascript )?function(?: (?:called|named) ([\w$]+))?(?: (?:that|which|to))? /,
  );
  const name = header?.[1];
  if (header) s = s.slice(header[0].length);
  const request = algorithm(s, name);
  if (request) return programTask(request.program, request.inputs);
  const stages = namedStages(s, name ?? "calculate");
  if (stages) return programTask(stages);
  // Parse each clause with the existing type checks before extraction.
  if (
    !/["']/.test(s) &&
    !s.startsWith("say ") &&
    !s.startsWith("then ") &&
    / then /.test(s)
  ) {
    const [first, ...rest] = s.split(/ (?:and )?then /);
    let task = planRequest(first, previous, legacy);
    for (const next of rest)
      task = planRequest("then " + next, task.plan, legacy);
    if (
      task.plan &&
      rest.length >= 2 &&
      !task.plan.ops.slice(0, -1).some((op) => op === "min" || op === "max")
    ) {
      const p = expand(task.plan);
      if (name) p.name = identifier(name);
      return programTask(decompose(p));
    }
    if (name && task.plan)
      return programTask({ ...expand(task.plan), name: identifier(name) });
    return task;
  }
  if (/^(double|square|reverse|uppercase) it$/.test(s))
    s = "then " + s.split(" ")[0];
  const continuation = s.startsWith("then ");
  if (continuation && !previous)
    throw Error("Ambiguous request. Start with a function first.");
  const clause = continuation ? s.slice(5) : s;
  if (continuation && previous) {
    const reductions = new Map<string, string[]>([
      ["average", ["mean"]],
      ["mean", ["mean"]],
      ["median", ["ascending", "middle", "mean"]],
      ["mode", ["histogram", "mostFrequent"]],
      ["reverse the array", ["reverseArray"]],
      ["sort", ["ascending"]],
      ["deduplicate", ["distinct"]],
    ]);
    const ops = reductions.get(
      clause.replace(/^(?:find |calculate )?(?:the )?/, ""),
    );
    if (ops) {
      const p = expand(previous),
        end = p.body.at(-1);
      if (end?.do !== "return") throw Error("Unsupported continuation");
      for (const op of ops) end.value = call(op, end.value);
      return programTask(decompose(p));
    }
  }
  const mapping = clause.match(
    /^(?:multiply each (?:number|element|item)(?: in (?:an |the )?array)? by (-?\d+(?:\.\d+)?)|(add|subtract) (-?\d+(?:\.\d+)?) (?:to|from) each (?:number|element|item)(?: in (?:an |the )?array)?)$/,
  );
  if (mapping) {
    const p: Program = continuation
      ? expand(previous!)
      : {
          name: name ?? "transform",
          params: [{ id: "numbers", type: "number[]" }],
          body: [{ do: "return", value: ref("numbers") }],
        };
    const end = p.body.at(-1)!;
    if (end.do !== "return") throw Error("Unsupported mapping");
    const op = mapping[1] ? "*" : mapping[2] === "add" ? "+" : "-";
    end.value = call(
      "map" + op,
      end.value,
      lit(Number(mapping[1] ?? mapping[3])),
    );
    return programTask(p);
  }
  const adjustment = clause.match(
    /^(add|subtract) (-?\d+(?:\.\d+)?|[a-z]+)(?: (?:to|from) (?:a number|it|the result))?$/,
  );
  const scale = clause.match(
    /^(multiply|divide) (?:a number|it|the result) by (-?\d+(?:\.\d+)?|[a-z]+)$/,
  );
  const repeat = clause.match(
    /^repeat (?:a string|it|the result) (\w+) times$/,
  );
  const transform = adjustment ?? scale ?? repeat;
  if (
    transform &&
    (counts.includes(transform[2] ?? transform[1]) ||
      Number.isFinite(Number(transform[2] ?? transform[1])))
  ) {
    const token = transform[2] ?? transform[1],
      n = counts.includes(token) ? count(token) : Number(token);
    if (repeat && (!Number.isInteger(n) || n < 0 || n > 512))
      throw Error("Unsupported repetition count");
    const op = repeat
      ? "repeat"
      : transform[1] === "add"
        ? "+"
        : transform[1] === "subtract"
          ? "-"
          : transform[1] === "divide"
            ? "/"
            : "*";
    const id = repeat ? "text" : "value";
    const p: Program = continuation
      ? expand(previous!)
      : {
          name: name ?? (repeat ? "repeat" : transform[1]),
          params: [{ id, type: repeat ? "string" : "number" }],
          body: [{ do: "return", value: ref(id) }],
        };
    const end = p.body.at(-1)!;
    if (end.do !== "return")
      throw Error("Ambiguous reference. Return a value first.");
    end.value = call(op, end.value, lit(n));
    return programTask(p);
  }
  if (continuation && previous) {
    const tail = clause.replace(
      /^convert (?:it|the string|string) to uppercase$/,
      "uppercase",
    );
    if (!previous.program) return legacy("then " + tail, previous);
    const p = expand(previous),
      end = p.body.at(-1)!;
    if (end.do !== "return")
      throw Error("Ambiguous reference. Return a value first.");
    const extra = legacy(tail);
    if (!extra.plan) throw Error("Unsupported continuation");
    for (const op of extra.plan.ops) end.value = call(op, end.value);
    return programTask(p);
  }
  const arithmetic = formula(s, name ?? "calculate");
  if (arithmetic) return programTask(decompose(arithmetic));
  const result = (
    label: string,
    value: Expr,
    ids: string[] = [],
    type: Kind = "number",
    output: "print" | "return" = "return",
  ) =>
    programTask({
      name: name ?? label,
      params: ids.map((id) => ({ id, type })),
      body: [{ do: output, value }],
    });
  const template = s.match(
    /^(print|return) (".*") with (?:parameter )?([\w$]+)$/,
  );
  if (template) {
    const id = identifier(template[3]);
    let literal: unknown;
    try {
      literal = JSON.parse(template[2]);
    } catch {
      throw Error("Ambiguous template. Use double quotes.");
    }
    if (typeof literal !== "string") throw Error("Unsupported template");
    const parts = literal.split("{" + id + "}");
    if (parts.length < 2 || parts.length > 8)
      throw Error("Ambiguous template. Use {" + id + "} one to seven times.");
    const value = parts
      .slice(1)
      .reduce<Expr>(
        (e, part) => call("concat", e, call("concat", ref(id), lit(part))),
        lit(parts[0]),
      );
    return result(
      "format",
      value,
      [id],
      "string",
      template[1] === "print" ? "print" : "return",
    );
  }
  let m = s.match(/^(print|say|return) (.+)$/s);
  if (m) {
    const v = m[2];
    if (
      /^["']|^(?:true|false|null|-?\d+(?:\.\d+)?)$/.test(v) ||
      m[1] === "say"
    ) {
      let literal: Value;
      try {
        literal =
          v.startsWith("'") && /^'[^']*'$/.test(v)
            ? v.slice(1, -1)
            : JSON.parse(v);
      } catch {
        if (m[1] !== "say" || /["']/.test(v))
          throw Error("Ambiguous literal. Could you quote the exact text?");
        literal = v;
      }
      if (!valid(literal)) throw Error("Unsupported literal");
      return result(
        "message",
        lit(literal),
        [],
        "number",
        m[1] === "return" ? "return" : "print",
      );
    }
  }
  if ((m = s.match(/^print (?:the )?(?:numbers? )?from (-?\d+) to (-?\d+)$/))) {
    if (+m[1] > +m[2]) throw Error("Unsupported descending range");
    return programTask({
      name: name ?? "printRange",
      params: [],
      body: [
        {
          do: "for",
          id: "i",
          start: +m[1],
          end: +m[2],
          body: [{ do: "print", value: ref("i") }],
        },
      ],
    });
  }
  s = s.replace(/^return (?:the )?/, "");
  if (
    !/ (negative|positive|even|odd|all|the|distinct) numbers$/.test(s) &&
    (m = s.match(
      /^(add|sum|multiply|larger|smaller|largest|smallest|product)(?: of)? (\w+) numbers(?: together)?$/,
    ))
  ) {
    const n = count(m[2]);
    if (n < 2 || n > 6) throw Error("Unsupported argument count");
    const ids = Array.from({ length: n }, (_, i) =>
      String.fromCharCode(97 + i),
    );
    const op = m[1],
      binary = /multiply|product/.test(op)
        ? "*"
        : /small/.test(op)
          ? "<"
          : /larg/.test(op)
            ? ">"
            : "+";
    const value = ["<", ">"].includes(binary)
      ? call(binary === ">" ? "max" : "min", { array: ids.map(ref) })
      : ids.map(ref).reduce((a, b) => call(binary, a, b));
    return result(op, value, ids);
  }
  if (
    /^check (?:whether|if) (?:a )?number is (?:positive or negative|negative or positive)$/.test(
      s,
    )
  ) {
    const sign = (op: string, label: string, no: Expr): Expr => ({
      condition: call(op, ref("value"), lit(0)),
      yes: lit(label),
      no,
    });
    return result(
      "sign",
      sign(">", "positive", sign("<", "negative", lit("zero"))),
      ["value"],
    );
  }
  if (/^greet (?:a )?(?:person|someone|user) by name$/.test(s))
    return result(
      "greet",
      call("concat", lit("Hello, "), call("concat", ref("name"), lit("!"))),
      ["name"],
      "string",
    );
  if (
    (m = s.match(
      /^(?:find )?(?:the )?(first|second|third|fourth|fifth|\d+th) (largest|smallest) (distinct )?(?:number )?(?:in (?:(?:an|a|the) )?array|numbers)$/,
    ))
  ) {
    const n =
      ["first", "second", "third", "fourth", "fifth"].indexOf(m[1]) + 1 ||
      parseInt(m[1]);
    const data = m[3] ? call("distinct", ref("numbers")) : ref("numbers");
    return result(
      "rank",
      call(
        "at",
        call(m[2] === "largest" ? "descending" : "ascending", data),
        lit(n - 1),
      ),
      ["numbers"],
      "number[]",
    );
  }
  if (/^(?:add|multiply|repeat|print|greet|return|say|convert)$/.test(s))
    throw Error(
      "Ambiguous request. What inputs or literal values should I use?",
    );
  s = s
    .replace(
      /\b(?:and )?convert (?:it|string|the string) to uppercase/g,
      "then uppercase",
    )
    .replace(/^then uppercase$/, "uppercase string")
    .replace(/ and (?:then )?/g, " then ")
    .replace(/ (?:them|it)$/, "")
    .replace(
      /\b(square|double) each ((?:(?:positive|negative|odd|even) )*)numbers?(?: in an array)?/g,
      (_, op, filters) =>
        filters
          ? filters
              .trim()
              .split(" ")
              .map((f: string) => f + " array")
              .join(" then ") +
            " then " +
            op +
            " each number"
          : op + " each number",
    );
  const task = legacy(s, previous);
  if (!task.plan) throw Error("Ambiguous request. Provide examples directly.");
  if (name)
    return programTask({ ...expand(task.plan), name: identifier(name) });
  return task;
}
