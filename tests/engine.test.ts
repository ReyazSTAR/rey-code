import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { run, type Job } from "../src/search";
import { interpret, tree, type Plan, type Value } from "../src/ir";
import { remember } from "../src/memory";
function solve(prompt: string, memory: Plan[] = []) {
  const r = run(
    { task: parse(prompt), memory, mode: "Balanced", skip: 0 },
    () => {},
  );
  assert.ok("solution" in r);
  return r.solution;
}
const cases: [string, Value, Value][] = [
  ["Create a function that doubles a number.", -10, -20],
  ["Create a function that checks whether a number is even.", -8, true],
  ["Find the largest number in an array.", [-30, -90], -30],
  ["Find the largest number in an array.", [], null],
  ["Reverse a string.", "🗻x", "x🗻"],
  ["Sum all positive numbers in an array.", [9, 9, -100], 18],
];
for (const [prompt, x, y] of cases)
  test(prompt + " " + JSON.stringify(x), () => {
    const s = solve(prompt);
    assert.deepEqual(new Function(s.source + "\nreturn " + s.name)()(x), y);
  });
test("errors distinguish ambiguity from unsupported requests", () => {
  for (const s of ["create a function", "1 -> 2", "2 -> 3;2 -> 4"])
    assert.throws(() => parse(s), /Ambiguous/);
  for (const s of [
    "sort a string",
    "double a string",
    "reverse a string then sum",
    "build a website",
    "constructor",
    "double a number and reverse",
  ])
    assert.throws(() => parse(s), /Unsupported/);
  assert.throws(() => tree({ input: "number", ops: ["sum"] }));
});
test("conversation continuation", () => {
  const t = parse("then square the result", parse("sum negative numbers").plan);
  assert.equal(interpret(t.plan!, [-1, 3, -4]), 25);
});
test("verified plans are deduplicated and rechecked", () => {
  const s = solve("double a number");
  const list = remember(remember([], s, "double"), s, "double");
  assert.equal(list.length, 1);
  assert.equal(list[0].hits, 2);
  assert.ok(solve("3 -> 6; 4 -> 8", [s.plan]).reused);
  assert.ok(!solve("3 -> 9; 4 -> 16", [s.plan]).reused);
});
test("budget and checkpoint", () => {
  const j: Job = {
    task: parse("1 -> 999; 2 -> 888"),
    skip: 0,
    mode: "Eco",
    memory: [],
  };
  const r = run(j, () => {});
  assert.equal(r.tried, 100);
  assert.equal(run({ ...j, skip: r.tried }, () => {}).tried, 200);
});
test("example values remain data", () => {
  const s = solve(
    JSON.stringify([
      ["a", "a"],
      ["\u2028throw Error()", "\u2028throw Error()"],
    ]),
  );
  assert.deepEqual(s.plan.ops, []);
});
test("stagnating searches return an interruptible checkpoint", () => {
  const r = run(
    { task: parse("1 → 999; 2 → 888"), memory: [], mode: "Unlimited", skip: 0 },
    () => {},
  );
  assert.ok("reason" in r);
  assert.equal(r.reason, "Search stagnated");
});
test("mapped and filtered collections compose with reductions", () => {
  const s = solve("Square each positive number then sum");
  assert.deepEqual(s.plan.ops, ["positive", "squareEach", "sum"]);
});
