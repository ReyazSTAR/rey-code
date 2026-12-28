import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { run } from "../src/search";

const cases: [string, unknown[], unknown][] = [
  ["Multiply a number by -3 then subtract 8 then double", [-7], 26],
  ["Sum negative even numbers then add 21", [[6, -3, -4, -2]], 15],
  ["Repeat a string seven times then length", ["aB"], 14],
  [
    "Generate a function named route9 with parameters ka9 and quantity that returns ka9 minus square quantity",
    [11, -4],
    -5,
  ],
  ['Return "☀ {city} / {city}" with parameter city', ["Å"], "☀ Å / Å"],
  [
    "Find the fourth largest unique number in the array",
    [[2, 4, 2, 0, -5, 4]],
    -5,
  ],
  ["inputs: [1,3] -> -2; [-2,3] -> -5; [4,2] -> 2", [12, 9], 3],
  [
    "Squar each positive even number then sum then decrement",
    [[1, 2, -4, 8]],
    67,
  ],
];
for (const [prompt, args, expected] of cases)
  test("transfer " + prompt, () => {
    const result = run(
      { task: parse(prompt), memory: [], mode: "Balanced", skip: 0 },
      () => {},
    );
    assert.ok("solution" in result);
    const { source, name } = result.solution;
    assert.deepEqual(
      new Function(source + "\nreturn " + name)()(...args),
      expected,
    );
  });
