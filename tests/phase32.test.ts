import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { run, type Mode } from "../src/search";
import { interpret, validList, type Plan, type Value } from "../src/ir";
import { dependencies } from "../src/goals";

function solve(prompt: string, memory: Plan[] = [], mode: Mode = "Balanced") {
  const r = run({ task: parse(prompt), mode, memory, skip: 0 }, () => {});
  assert.ok("solution" in r, prompt);
  const s = r.solution;
  const fn = new Function(s.source + "\nreturn " + s.name)();
  function check(x: Value, y: Value) {
    const original = structuredClone(x);
    assert.deepEqual(interpret(s.plan, x), y, prompt + " interpreter");
    assert.deepEqual(
      s.plan.program?.params.length === 2 ? fn(...(x as number[])) : fn(x),
      y,
      prompt + " JavaScript",
    );
    assert.deepEqual(x, original);
  }
  return { s, fn, check, tried: r.tried };
}
const cases: [string, Value, Value][] = [
  ["Calculate the factorial of a number", 10, 3628800],
  ["Fibonacci", 19, 4181],
  ["Check if a number is prime", 997, true],
  ["GCD of two numbers", [-252, 105], 21],
  ["LCM of two numbers", [-12, 18], 36],
  ["Reverse an array", [5, 2, -8], [-8, 2, 5]],
  ["Remove duplicates from an array", [2, 1, 2, 3, 1], [2, 1, 3]],
  ["Sort an array", [4, 12, -2, 1], [-2, 1, 4, 12]],
  ["Find the median of an array", [8, -3, 10, 4], 6],
  ["Average", [1, -2, 7], 2],
  ["Character frequency", "🌻x🌻", { "🌻": 2, x: 1 }],
  ["Check whether a string is a palindrome", "🌟x🌟", true],
  ["Mode", [6, 9, 9, 6], 6],
  ["Flatten a nested array", [[1, [3, [-2]]], [], 8], [1, 3, -2, 8]],
  ["Average squared distinct positives", [-7, 3, 2, 3, 0], 6.5],
  [
    "Find the three largest distinct evens",
    [5, 2, 8, 8, 4, -2, 10],
    [10, 8, 4],
  ],
  ["Count words longer than 4 characters", "three   a\nhello 🌟🌟🌟🌟", 2],
  ["Reverse each word in place", " now\tß🌼  go! ", " won\t🌼ß  !og "],
  [
    "Group numbers by sign",
    [3, -4, 0, 2],
    { negative: [-4], zero: [0], positive: [3, 2] },
  ],
  ["Average only valid numbers", [null, false, 3, "8", 7, [9]], 5],
];
for (const [prompt, x, y] of cases)
  test("3.2 " + prompt, () => {
    const { s, check } = solve(prompt);
    check(x, y);
    assert.ok(s.goal.success.includes("JavaScript"));
    assert.ok(dependencies(s.plan).length > 1);
    assert.ok(s.builtins.length);
  });

test("independent number and array oracles, seed 3271", () => {
  let seed = 3271;
  const random = () => ((seed = (seed * 16807) % 2147483647) % 61) - 30;
  const prime = solve("primality"),
    gcd = solve("greatest common divisor"),
    lcm = solve("least common multiple");
  const median = solve("median"),
    top = solve("top 2 distinct odd numbers"),
    mode = solve("mode");
  for (let i = 0; i < 60; i++) {
    const a = Math.abs(random()),
      b = Math.abs(random()),
      n = a * b;
    const range = Array.from({ length: Math.max(a, b) }, (_, j) => j + 1);
    const d = range.filter((j) => a % j === 0 && b % j === 0).at(-1) ?? 0;
    gcd.check([a, b], d);
    lcm.check([a, b], n === 0 ? 0 : n / d);
    prime.check(
      n,
      n > 1 &&
        !Array.from({ length: n - 2 }, (_, j) => j + 2).some(
          (j) => n % j === 0,
        ),
    );
    const xs = Array.from({ length: i % 13 }, random),
      ordered = [...xs].sort((a, b) => a - b);
    const mid = xs.length / 2;
    median.check(
      xs,
      xs.length
        ? (ordered[Math.floor(mid)] + ordered[Math.ceil(mid) - 1]) / 2
        : null,
    );
    top.check(
      xs,
      ordered
        .reverse()
        .filter((v, i, a) => v % 2 !== 0 && a.indexOf(v) === i)
        .slice(0, 2),
    );
    const count = (k: number) => xs.filter((n) => n === k).length;
    mode.check(
      xs,
      xs.length
        ? xs.reduce((best, v) => (count(v) > count(best) ? v : best))
        : null,
    );
  }
});
test("recursion, collection limits and empty collections", () => {
  const fact = solve("factorial");
  fact.check(0, 1);
  fact.check(
    170,
    Array.from({ length: 170 }, (_, i) => i + 1).reduce((a, b) => a * b, 1),
  );
  for (const n of [-1, 2.5, 171]) fact.check(n, null);
  solve("fibonacci").check(79, null);
  solve("prime").check(16777217, null);
  solve("lcm").check([0, 0], 0);
  const flat = solve("flatten");
  let input: any = [1];
  for (let i = 0; i < 16; i++) input = [input];
  flat.check(input, [1]);
  assert.ok(validList(input));
  for (const x of [[input], Array(513).fill(0), [1, "bad"]]) {
    assert.throws(() => interpret(flat.s.plan, x));
    assert.throws(() => flat.fn(x));
  }
  assert.ok(!validList([input]));
  for (const prompt of [
    "average",
    "mode",
    "median",
    "average only valid numbers",
  ])
    solve(prompt).check([], null);
  assert.throws(
    () => parse("count words above a length threshold"),
    /Ambiguous/,
  );
  assert.throws(() => parse("average positive negative numbers"), /Ambiguous/);
});
test("recursive sketch infers seeds and coefficients, with bounded depth", () => {
  const { s, check } = solve(
    "0 -> 3; 1 -> 4; 2 -> 11; 3 -> 26; 4 -> 63; 5 -> 152",
  );
  assert.equal(s.origin, "Synthesized from examples");
  assert.ok(s.plan.ops.includes("recurrence"));
  check(6, 367);
  check(79, null);
});
test("new branch constants and verified reuse must satisfy fresh counterexamples", () => {
  const first = solve("-3 -> -6; -1 -> -2; 0 -> 7; 3 -> 10; 6 -> 13");
  first.check(-8, -16);
  first.check(11, 18);
  assert.ok(first.s.plan.ops.includes("choose"));
  assert.equal(
    solve("-2 -> -4; 4 -> 11", [first.s.plan]).s.origin,
    "Verified reuse",
  );
  const second = solve("-3 -> -6; -1 -> -2; 0 -> 9; 3 -> 12; 6 -> 15", [
    first.s.plan,
  ]);
  second.check(4, 13);
  assert.equal(second.s.reused, false);
});
test("example search composes typed operations, prunes and resumes", () => {
  const q =
    "[[[-2,2,3,3],6.5],[[4,5,4],20.5],[[-1],null],[[6,2,5],21.666666666666668]]";
  const { s, check } = solve(q);
  check([2, -5, 5, 0, 2], 14.5);
  assert.ok(s.work.equivalent > 0);
  const task = parse(q);
  let skip = 0;
  for (let i = 0; i < 20; i++) {
    const r = run({ task, skip, mode: "Eco", memory: [] }, () => {});
    if ("solution" in r) {
      assert.ok(skip > 0);
      assert.deepEqual(r.solution.plan, s.plan);
      return;
    }
    assert.equal(r.reason, "Budget reached");
    skip = r.tried;
  }
  assert.fail("checkpoint did not recover");
});
test("typed continuations and example collections", () => {
  solve("square each positive number then average").check([-1, 2, 3], 6.5);
  solve("[[[1,[2]],[1,2]], [[],[]]]").check([[4], [[1]]], [4, 1]);
  solve('[[[3,"4",1],2],[[false,8],8],[[],null]]').check([null, 3, 5], 4);
  solve("inputs: [28,12] -> 4; [8,6] -> 2; [18,3] -> 3").check([91, 52], 13);
});

test("predicates from examples and nested list continuation", () => {
  solve('[["level",true],["aa",true],["ab",false],["abc",false]]').check(
    "otto",
    true,
  );
  solve("flatten a nested array then average").check(
    [
      [1, 4],
      [2, 5],
    ],
    3,
  );
  assert.throws(() => parse("reverse words"), /Ambiguous/);
});
