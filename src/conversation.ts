import { expand, programTask } from "./planner";
import { call, lit, ref, identifier } from "./program";
import type { Solution } from "./search";
import type { Task } from "./parser";

export function edit(raw: string, current?: Solution): Task | undefined {
  if (!current) return;
  const s = raw
    .trim()
    .replace(/[.?!]$/, "")
    .replace(/^now /i, "");
  const rename = s.match(
    /^(?:rename (?:it|the function)|change (?:the |its )?(?:function )?name)(?: to)? ([\w$]+)$/i,
  );
  const add = s.match(
    /^add (?:another |a )?parameter(?: (?:called |named )?([\w$]+))?$/i,
  );
  if (/^(?:rename (?:it|the function)|change (?:the )?function name)$/i.test(s))
    throw Error(
      "Ambiguous name. What should I call it? Try “rename it to calculate”.",
    );
  if (
    !rename &&
    !add &&
    !/^(?:make it shorter|(?:make it )?return (?:the )?result(?: instead of printing it)?|add input validation|handle empty arrays)$/i.test(
      s,
    )
  )
    return;
  const p = expand(current.plan),
    end = p.body.at(-1)!;
  let inputs = current.pairs.map(([x]) => x);
  if (rename) p.name = identifier(rename[1]);
  else if (add) {
    if (
      !p.params.length ||
      p.params.some((a) => a.type !== "number") ||
      end.do !== "return"
    )
      throw Error("Ambiguous parameter. Start with a numeric return function.");
    const id = identifier(add[1] ?? "arg" + (p.params.length + 1));
    if (p.params.some((a) => a.id === id))
      throw Error("Unsupported duplicate parameter");
    if ("call" in end.value && ["+", "*"].includes(end.value.call))
      end.value = call(end.value.call, end.value, ref(id));
    else throw Error("Ambiguous parameter. Should I add or multiply it?");
    p.params.push({ id, type: "number" });
    inputs = inputs.map((x, i) => [
      ...(Array.isArray(x) ? x : [x as number]),
      i - 2,
    ]);
  } else if (/shorter/i.test(s)) {
    if (p.body.length !== 1 || end.do !== "return")
      throw Error("Unsupported shortening for statements.");
    p.compact = true;
  } else if (/validation/i.test(s)) {
    if (!p.params.length) throw Error("Unsupported validation without inputs");
    for (const { id, type } of p.params)
      p.body.unshift({
        do: "if",
        test: call("invalid" + type, ref(id)),
        body: [{ do: "return", value: lit(null) }],
      });
  } else if (/empty/i.test(s)) {
    if (p.params[0]?.type !== "number[]")
      throw Error("Unsupported input. Expected an array.");
    p.body.unshift({
      do: "if",
      test: call("empty", ref(p.params[0].id)),
      body: [{ do: "return", value: lit(null) }],
    });
  } else if (end.do === "print")
    p.body[p.body.length - 1] = { do: "return", value: end.value };
  else
    throw Error(
      "Unsupported edit. Select a function with a single print statement.",
    );
  const task = programTask(p, inputs);
  if (rename || /shorter|validation/i.test(s)) task.pairs = current.pairs;
  return task;
}
