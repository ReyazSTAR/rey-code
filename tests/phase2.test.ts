import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { run } from "../src/search";
import { interpret, type Value } from "../src/ir";
import { edit } from "../src/conversation";
import { dependencies } from "../src/goals";
function solve(s: string) {
  const r = run(
    { task: parse(s), memory: [], mode: "Balanced", skip: 0 },
    () => {},
  );
  assert.ok("solution" in r, s);
  return r.solution;
}
const cases: [string, Value, Value][] = [
  ["Create a function that says hello world.", null, "hello world"],
  ["Creative a function that says hello world.", null, "hello world"],
  ['Write a function that returns "Good morning".', null, "Good morning"],
  ["Print the numbers from 1 to 10.", null, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
  ["Create a function that adds two numbers.", [4, -2], 2],
  ["Multiply three numbers together.", [3, 6, -1], -18],
  ["Check whether a number is positive or negative.", 0, "zero"],
  ["Return the larger of two numbers.", [8, 5], 8],
  ["Create a function that greets a person by name.", "Jo", "Hello, Jo!"],
  ["Repeat a string five times.", "q", "qqqqq"],
  ["Reverse a string and convert it to uppercase.", "hey", "YEH"],
  ["Square every positive number in an array and sum them.", [-1, 3, 2], 13],
  ["Count all negative odd numbers in an array.", [-3, -2, -1], 2],
  ["Find the second largest distinct number in an array.", [4, 4, 2], 2],
  ["inputs: [2,3] -> 6; [4,5] -> 20; [1,1] -> 1", [3, 9], 27],
  ["2 -> 39; 5 -> 42; -1 -> 36", 10, 47],
];
for (const [s, x, y] of cases)
  test(s, () => assert.deepEqual(interpret(solve(s).plan, x), y));
test("repair verifies changed AST", () => {
  for (const [source, actual, reason] of [
    ["return value + 2", [4, -1, 2, 9, 3.5, 14], "Substitute"],
    ["return value * 7", [14, -21, 0, 49, 10.5, 84], "Adjust"],
    ["return value", [2, -3, 0, 7, 1.5, 12], "Insert"],
  ] as const) {
    const r = run(
      {
        task: parse("double a number"),
        failure: { source, actual: [...actual] },
        memory: [],
        mode: "Eco",
        skip: 0,
      },
      () => {},
    );
    assert.ok("solution" in r);
    assert.match(r.solution.repair!, new RegExp(reason));
  }
});
test("named parameters and expression dependencies", () => {
  const s = solve(
    "Write a function named costEstimate with parameters qtyZ and rateB that returns qtyZ times rateB plus 8",
  );
  assert.equal(interpret(s.plan, [3, 4]), 20);
  assert.equal(s.name, "costEstimate");
  assert.deepEqual(dependencies(s.plan)[2].requires, [0, 1]);
});
test("edits preserve tests", () => {
  let s = solve("add two numbers");
  for (const msg of [
    "rename it to flux",
    "add another parameter",
    "Make it shorter.",
    "add input validation",
  ]) {
    const task = edit(msg, s)!;
    const r = run({ task, memory: [], mode: "Eco", skip: 0 }, () => {});
    assert.ok("solution" in r);
    s = r.solution;
  }
  const fn = new Function(s.source + ";return flux")();
  assert.equal(fn(6, 4, 1), 11);
  assert.equal(fn("x", 4, 1), null);
  assert.equal(
    interpret(
      edit("Handle empty arrays.", solve("sum all numbers"))!.plan!,
      [],
    ),
    null,
  );
});
test("literal transformations across continuations", () => {
  assert.equal(
    interpret(
      solve("Multiply a number by 7 then add 2 then square the result").plan,
      2,
    ),
    256,
  );
  assert.equal(
    interpret(
      solve(
        "Reverse a string and then convert it to uppercase then repeat it three times",
      ).plan,
      "abc",
    ),
    "CBACBACBA",
  );
  assert.throws(
    () => parse("double a number then repeat it three times"),
    /type/,
  );
});
test("interpolation treats placeholder data literally", () => {
  assert.equal(
    interpret(
      solve('Return "Welcome, {who}!" with parameter who').plan,
      "<script>",
    ),
    "Welcome, <script>!",
  );
});
