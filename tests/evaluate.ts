// Reproducible external oracles. Never imported by the application.
import { parse, type Task } from "../src/parser";
import { run, type Solution } from "../src/search";
import { edit } from "../src/conversation";
import { bytes, remember, type Entry } from "../src/memory";
import { show, type Value } from "../src/ir";
import type { Failure } from "../src/repair";
let state = 47981;
const random = () =>
  (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
let total = 0,
  parsed = 0,
  correct = 0,
  candidates = 0,
  generated = 0,
  ms = 0,
  history: Entry[] = [];
const failures: string[] = [];
function check(
  prompt: string,
  args: Value[],
  expected: Value,
  current?: Solution,
  failure?: Failure,
) {
  total++;
  try {
    const task: Task =
      (current && edit(prompt, current)) || parse(prompt, current?.plan);
    parsed++;
    const r = run(
      { task, memory: [], mode: "Balanced", skip: 0, failure },
      () => {},
    );
    candidates += r.tried;
    ms += r.elapsed;
    generated += r.executed;
    if (!("solution" in r)) throw Error(r.reason);
    const s = r.solution;
    const logs: Value[] = [];
    const fn = new Function("console", s.source + "\nreturn " + s.name)({
      log: (v: Value) => logs.push(v),
    });
    const actual = fn(...args);
    if (show(actual === undefined ? logs : actual) !== show(expected))
      throw Error("Unseen output mismatch");
    history = remember(history, s, prompt);
    correct++;
    return s;
  } catch (e) {
    failures.push(prompt + " — " + String(e));
  }
}
for (let i = 0; i < 12; i++) {
  const k = 4 + Math.floor(random() * 79),
    id = "Z_" + Math.floor(random() * 100000);
  const literal = "🪁 " + id + '!? "' + k + '" <tag>';
  check(
    "Compose a functon named " + id + " that returns " + show(literal),
    [],
    literal,
  );
  check(
    "Write a function with parameters " +
      id +
      " and delta that returns square " +
      id +
      " minus delta times " +
      k,
    [5, 2],
    25 - 2 * k,
  );
  check(
    "1 -> " + (1 + k) + "; 4 -> " + (4 + k) + "; -9 -> " + (-9 + k),
    [12],
    12 + k,
  );
}
check(
  "Double each negative number then count then triple",
  [[0, -1, -3, 8]],
  6,
);
check(
  "Square each negative odd number then sum then increment",
  [[-1, 3, -7, 2]],
  51,
);
check(
  "Filter positive numbers then square each number then find the smallest number",
  [[5, -4, 7]],
  25,
);
check("Find the third smallest unique number in a list", [[3, 1, 5, 2, 1]], 3);
check("Revers a string then uppercase then length", ["aß"], 3);
check("inputs: [1,2] -> 5; [3,4] -> 11; [6,-1] -> 4; [2,0] -> 2", [5, 4], 13);
check("inputs: [2,3,4] -> 10; [4,-5,1] -> -19; [1,7,0] -> 7", [3, 4, 5], 17);
check("Display numbers from -2 to 2", [], [-2, -1, 0, 1, 2]);
const a = check("multiply two numbers", [4, 7], 28);
const b = check("rename it to blend", [5, 6], 30, a);
const c = check("add another parameter", [2, 3, 5], 30, b);
check("make it shorter", [1, 2, 8], 16, c);
const heldout = { total, parsed, correct };
let repairs = 0,
  regenerated = 0;
for (const [prompt, source, actual, arg, expected, error] of [
  ["triple a number", "return value + 3", [5, 0, 3, 10, 4.5, 15], 8, 24, ""],
  [
    "double a number",
    "return value * 9",
    [18, -27, 0, 63, 13.5, 108],
    -6,
    -12,
    "",
  ],
  ["increment a number", "return value", [2, -3, 0, 7, 1.5, 12], 90, 91, ""],
  [
    "double a number",
    "function double(value){return value * 2",
    [],
    10,
    20,
    "SyntaxError: Unexpected end",
  ],
  [
    "check whether a number is positive or negative",
    'return (value < 0 ? "positive" : "negative")',
    ["negative", "positive", "negative", "negative", "negative", "negative"],
    -8,
    "negative",
    "",
  ],
  ["reverse a string", "return 42", [42, 42, 42, 42, 42, 42], "abc", "cba", ""],
] as [string, string, Value[], Value, Value, string][]) {
  const s = check(prompt, [arg], expected, undefined, {
    source,
    actual,
    error,
  });
  if (s?.repair) {
    if (/verified plan/.test(s.repair)) regenerated++;
    else repairs++;
  }
}
const reject = [
  "fetch a website",
  "sort a string",
  "delete my documents",
  "reverse a number",
  "sum prime numbers",
  "double a number unless negative",
  "multiply",
  "create a function",
  "2 -> 5; 2 -> 6",
  "repeat a string 999999 times",
  "print numbers from 1 to 999999",
  "a".repeat(12001),
  "square a number " + "then square ".repeat(14),
];
let rejected = 0;
for (const prompt of reject) {
  try {
    parse(prompt);
    failures.push("Accepted " + prompt.slice(0, 80));
  } catch {
    rejected++;
  }
}
console.log(
  JSON.stringify(
    {
      seed: 47981,
      heldout,
      repairCases: 6,
      repairs,
      regenerated,
      rejections: [rejected, reject.length],
      candidates,
      generated,
      workerAlgorithmMs: +ms.toFixed(3),
      storedEntries: history.length,
      serializedBytes: bytes(history),
      nodeHeapSampleBytes: process.memoryUsage().heapUsed,
      failures,
    },
    null,
    2,
  ),
);
if (failures.length) process.exitCode = 1;
