import test from "node:test";
import assert from "node:assert/strict";
import { parse, type Task } from "../src/parser";
import { dependencies } from "../src/goals";
import { interpret } from "../src/ir";
import { edit } from "../src/conversation";
import { run, type Solution } from "../src/search";

function solve(task: Task): Solution {
  const result = run({ task, mode: "Eco", skip: 0, memory: [] }, () => {});
  assert.ok("solution" in result);
  return result.solution;
}
function compiled(s: Solution) {
  return new Function(s.source + "\nreturn " + s.name)();
}
const checkout =
  "Build a function named checkout with parameters qty and unitCost that calculates discount as subtotal times 0.1 then computes subtotal as qty times unitCost then calculate tax as subtotal times 0.05 then return subtotal minus discount plus tax";
test("Order forward references and share subtotal across branches", () => {
  const s = solve(parse(checkout));
  assert.deepEqual(
    s.plan.program?.body.map((st) => (st.do === "helper" ? st.name : st.do)),
    ["calcSubtotal", "calcDiscount", "calcTax", "return"],
  );
  assert.equal(s.source.match(/= calcSubtotal\(/g)?.length, 1);
  assert.match(s.source, /function calcDiscount\(subtotal\)/);
  assert.equal(compiled(s)(5, 20), 95);
  assert.equal(interpret(s.plan, [0, 8]), 0);
  const nodes = dependencies(s.plan);
  const subtotal = nodes.find((n) => n.action === "subtotal = calcSubtotal")!;
  assert.equal(nodes.filter((n) => n.requires.includes(subtotal.id)).length, 3);
});
test("Repeated expressions use one helper with only the required parameters", () => {
  const s = solve(
    parse("with parameters x and y return square x plus square x minus y"),
  );
  assert.match(s.source, /function calcSquareResult\(x\)/);
  assert.equal(s.source.match(/= calcSquareResult\(x\)/g)?.length, 1);
  assert.equal(compiled(s)(-5, 3), 47);
});
test("Automatic decomposition handles typed array and string pipelines", () => {
  for (const [prompt, input, expected] of [
    ["Square each positive number then sum then add 3", [-5, 3, 4], 28],
    [
      "Reverse a string then uppercase then repeat it three times",
      "aB",
      "BABABA",
    ],
    ["Multiply a number by 2 then add 3 then square the result", 4, 121],
  ] as const) {
    const s = solve(parse(prompt));
    assert.ok(s.source.match(/function /g)!.length >= 3);
    assert.equal(compiled(s)(input), expected);
  }
});
test("Rename, validation and continuation preserve the helper graph", () => {
  let s = solve(parse(checkout));
  s = solve(edit("rename it to invoice", s)!);
  s = solve(edit("add input validation", s)!);
  s = solve(parse("then add 5", s.plan));
  assert.equal(s.name, "invoice");
  assert.equal(compiled(s)(5, 20), 100);
  assert.equal(compiled(s)("5", 20), null);
});
for (const [steps, reason] of [
  ["calculate a as b then calculate b as a then return a", /Circular/],
  ["calculate a as x then calculate a as x then return a", /Duplicate/],
  ["calculate a as x then return x", /Unused/],
  ["calculate a as unknown then return a", /operand/],
  ["calculate a as x > 0 then return a plus x", /type/],
  ["calculate x as 3 then return x", /Duplicate/],
  [
    "calculate a as x then calculate calcA as a then return calcA",
    /Duplicate helper/,
  ],
] as const)
  test("Reject " + steps, () =>
    assert.throws(() => parse("with parameter x " + steps), reason),
  );
