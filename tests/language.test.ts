import test from "node:test";
import assert from "node:assert/strict";
import { analyze, distance } from "../src/language";
import {
  call,
  lit,
  ref,
  executeProgram,
  emitProgram,
  type Program,
} from "../src/program";
import { fresh, revise, vocabulary, propose, imported } from "../src/knowledge";
import { parse } from "../src/parser";
test("lexical roles and corrections", () => {
  assert.equal(distance("kitten", "sitting"), 3);
  assert.equal(
    analyze('Creative a functon named Qxz that returns "Hi, Rey!"').text,
    'create a function named Qxz that return "Hi, Rey!"',
  );
  assert.equal(analyze("squar a number").text, "square a number");
});
test("bounded loop, assignment and nested object", () => {
  const p: Program = {
    name: "loop",
    params: [],
    body: [
      { do: "let", id: "i", value: lit(0) },
      {
        do: "while",
        test: call("<", ref("i"), lit(3)),
        body: [{ do: "set", id: "i", value: call("+", ref("i"), lit(1)) }],
      },
      { do: "return", value: { object: { value: ref("i") } } },
    ],
  };
  assert.deepEqual(executeProgram(p, null), { value: 3 });
  assert.deepEqual(new Function(emitProgram(p) + ";return loop()")(), {
    value: 3,
  });
});
test("confirmed vocabulary, rollback and hostile imports", () => {
  const k = fresh();
  const rule = propose(
    'When I say "shout", I mean convert text to uppercase.',
  )!;
  assert.deepEqual(rule, { word: "shout", op: "uppercase" });
  revise(k, rule);
  revise(k, rule);
  assert.deepEqual(parse("shout text", undefined, vocabulary(k)).plan?.ops, [
    "uppercase",
  ]);
  assert.equal(imported(JSON.stringify(k)).length, 1);
  revise(k, { word: "shout", op: null });
  assert.equal(vocabulary(k).shout, undefined);
  k.changes.pop();
  assert.equal(vocabulary(k).shout, "uppercase");
  assert.throws(() =>
    imported('{"version":2,"changes":[{"word":"shout","op":"eval"}]}'),
  );
});
