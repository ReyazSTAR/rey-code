import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/parser";
import { interpret, type Value } from "../src/ir";
import { programTask } from "../src/planner";
import { call, ref, lit } from "../src/program";
import {
  patterns,
  patternKey,
  bind,
  type Abstraction,
} from "../src/abstractions";
import { changeRules, fresh, undoRules } from "../src/knowledge";
import { discover } from "../src/discover";
import { run, type Job } from "../src/search";

function solve(job: Job) {
  const r = run(job, () => {});
  if (!("solution" in r)) throw Error(r.reason);
  return r;
}
function train(prompts: string[], rules: Abstraction[] = []) {
  const job: Job = {
    mode: "Balanced",
    memory: [],
    evidence: [],
    rules,
    skip: 0,
    task: parse(prompts[0]),
  };
  let rule;
  for (const prompt of prompts) {
    job.task = parse(prompt);
    const { solution } = solve(job);
    rule = discover(job, solution);
    job.memory.push(solution.plan);
    job.evidence!.push(solution.pairs);
  }
  return { job, rule };
}
const scale = [4, 5, 6].map((n) => "multiply each number by " + n);
const shift = [9, 12, 14].map((n) => "add " + n + " to a number");
for (const prompts of [scale, shift]) {
  test("learn and transfer " + prompts[0], () => {
    const { job, rule } = train(prompts);
    assert.ok(rule);
    assert.equal(rule.provenance.length, 3);
    assert.ok(rule.cost.with < rule.cost.without);
    const array = prompts === scale;
    const inputs: Value[] = array
      ? [[2, -4, 0], [1.5, 7], [], [-8, 0.25]]
      : [2, -4, 0, 0.25];
    for (const n of [-13, 0.5, 23]) {
      const oracle = (x: Value) =>
        Array.isArray(x) ? x.map((a) => a * n) : Number(x) + n;
      job.task = parse(
        JSON.stringify(inputs.slice(0, 2).map((x) => [x, oracle(x)])),
      );
      const baseline = solve(job),
        reuse = solve({ ...job, rules: [rule] });
      assert.equal(reuse.solution.abstraction?.n, n);
      assert.ok(reuse.tried < baseline.tried);
      for (const r of [baseline, reuse]) {
        const fn = new Function(
          r.solution.source + "\nreturn " + r.solution.name,
        )();
        for (const input of inputs) assert.deepEqual(fn(input), oracle(input));
      }
      console.log(rule.ops[0], n, baseline.tried, reuse.tried);
    }
  });
}
test("reject insufficient, duplicate, incompatible, unhelpful and inconsistent evidence", () => {
  const { rule } = train(scale);
  assert.ok(rule);
  assert.equal(train(scale.slice(1)).rule, undefined);
  assert.equal(train([...scale.slice(1), scale[1]]).rule, undefined);
  assert.equal(train(scale, [rule]).rule, undefined);
  assert.equal(
    train([...scale.slice(1), "add 9 to each number"]).rule,
    undefined,
  );
  assert.equal(
    train([4, 5, 6].map((n) => "add " + n + " to each number")).rule,
    undefined,
  );
  const { job } = train(scale);
  job.evidence![0][0][1] = [11];
  assert.equal(discover(job, solve(job).solution), undefined);
  assert.equal(patterns(parse("repeat a string 4 times").plan!).length, 0);
  assert.throws(() => bind(rule, Infinity));
});
test("typed matching preserves input position, operations, locals, loops and branches", () => {
  const make = (id: string, n: number) =>
    programTask({
      name: "compute",
      params: [{ id, type: "number" }],
      body: [
        { do: "let", id: "acc", value: ref(id) },
        {
          do: "for",
          id: "i",
          start: 1,
          end: 3,
          body: [
            { do: "set", id: "acc", value: call("+", ref("acc"), lit(n)) },
          ],
        },
        {
          do: "if",
          test: call(">", ref("acc"), lit(0)),
          body: [{ do: "return", value: ref("acc") }],
        },
        { do: "return", value: lit(0) },
      ],
    }).plan!;
  const a = patterns(make("amount", 4))[0],
    b = patterns(make("price", 11))[0];
  assert.equal(patternKey(a.pattern), patternKey(b.pattern));
  const bound = bind(a.pattern, 7);
  assert.equal(interpret(bound, 4), 25);
  assert.equal(interpret(bound, -40), 0);
  const unsafe = make("x", 1);
  const loop = unsafe.program!.body[1];
  if (loop.do === "for") loop.end = 99999;
  assert.deepEqual(patterns(unsafe), []);
});
test("failed guesses fall through and rollback restores the prior library", () => {
  const { rule, job } = train(scale);
  assert.ok(rule);
  const k = fresh();
  assert.ok(changeRules(k, [rule]));
  assert.equal(changeRules(k, [rule, rule]), false);
  assert.ok(changeRules(k, []));
  const restored = structuredClone(k);
  undoRules(restored);
  assert.deepEqual(restored.rules, [rule]);
  job.task = parse("[[[2,1],[3,2]],[[4,0],[5,1]]]");
  const r = solve({ ...job, rules: restored.rules });
  assert.equal(r.solution.abstraction, undefined);
  assert.ok(r.usage[rule.id] > 0);
  assert.deepEqual(interpret(r.solution.plan, [-8, 3]), [-7, 4]);
});
test("extract a common subtree from different enclosing programs", () => {
  const { rule } = train([
    "multiply a number by 4 then add 10",
    "multiply a number by 5 then subtract 3",
    "multiply a number by 6 then square",
  ]);
  assert.ok(rule);
  assert.deepEqual(rule.ops, ["*", "return"]);
  assert.equal(interpret(bind(rule, 19), -7), -133);
});
