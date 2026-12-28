import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { run } from "../src/search";
import type { Value } from "../src/ir";
const tasks: [string, Value, Value][] = [
  [
    "Count negative odd numbers in an array then square the result",
    [-1, -3, -4, 5, -5],
    9,
  ],
  ["Double the largest even number in an array", [-3, -8, -2], -4],
  ["Double the largest even number in an array", [3, 5], null],
  ["Reverse a string then uppercase", "Rey!?", "?!YER"],
  ["2 → 5; 3 → 7; -1 → -1", 17, 35],
  ["[1,-8,2] -> 3; [-7,4] -> 4; [] -> 0; [3,5] -> 8", [-4, 0, 11, 2], 13],
  ["[[2,9],[3,16],[-1,0],[4,25]]", -6, 25],
];
for (const [prompt, x, y] of tasks)
  test("held out " + prompt + " " + JSON.stringify(x), () => {
    const result = run(
      { task: parse(prompt), memory: [], mode: "Balanced", skip: 0 },
      () => {},
    );
    assert.ok("solution" in result);
    const { source, name } = result.solution;
    assert.deepEqual(new Function(source + "\nreturn " + name)()(x), y);
  });
