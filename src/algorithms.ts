import { type Kind, type Value } from "./ir";
import { type Expr, type Program, call, ref, lit, signature } from "./program";
import { decompose } from "./decompose";

// Solve missing intermediate types backwards. Only lossless or explicitly
// requested conversions are eligible; e.g. a list must never silently drop
// invalid entries while flattening.
const bridges = ["tokens", "histogram", "joinTokens"];
function connect(from: Kind, to: Kind, depth: number): string[] | undefined {
  if (from === to) return [];
  if (depth === 0) return;
  for (const op of bridges) {
    const sig = signature(op);
    if (sig.type !== to) continue;
    const prior = connect(from, sig.inputs[0], depth - 1);
    if (prior) return [...prior, op];
  }
}
type Step = string | [string, number];
function pipeline(name: string, input: Kind, steps: Step[], output?: Kind) {
  let type = input,
    value: Expr = ref("value");
  function adapt(target: Kind) {
    const path = connect(type, target, 2);
    if (!path)
      throw Error("Unsupported conversion from " + type + " to " + target);
    for (const edge of path) value = call(edge, value);
    type = target;
  }
  for (const step of steps) {
    const op = typeof step === "string" ? step : step[0];
    const sig = signature(op);
    adapt(sig.inputs[0]);
    value =
      typeof step === "string"
        ? call(op, value)
        : call(op, value, lit(step[1]));
    type = sig.type;
  }
  if (output) adapt(output);
  return decompose({
    name,
    params: [{ id: "value", type: input }],
    body: [{ do: "return", value }],
  });
}

const modifiers = new Map(
  Object.entries({
    square: "squareEach",
    squared: "squareEach",
    double: "doubleEach",
    positive: "positive",
    negative: "negative",
    even: "even",
    odd: "odd",
    distinct: "distinct",
  }),
);
function filters(phrase: string): Step[] | undefined {
  const steps: Step[] = [];
  for (const word of phrase.trim().split(/ +/).reverse()) {
    if (
      !word ||
      /^(?:numbers?|values?|each|elements?|all|the|a|an|array|of|in|from|only|and)$/.test(
        word,
      )
    )
      continue;
    const op = modifiers.get(word);
    if (!op) return;
    if (!steps.includes(op)) steps.push(op);
  }
  if (
    (steps.includes("positive") && steps.includes("negative")) ||
    (steps.includes("odd") && steps.includes("even"))
  )
    throw Error("Ambiguous filters. Choose one sign and one parity.");
  return steps;
}
const small = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
function quantity(s: string) {
  const n = /^\d+$/.test(s) ? Number(s) : small.indexOf(s);
  if (n < 0 || n > 512) throw Error("Unsupported count. Use 0 through 512.");
  return n;
}
type Request = { program: Program; inputs?: Value[] };
export function algorithm(text: string, name?: string): Request | undefined {
  const s = text
    .replace(/^(?:averaging|averages) /, "average ")
    .replace(/^(?:reversing|reverses) /, "reverse ")
    .replace(/^grouping /, "group ")
    .replace(/^counting /, "count ")
    .replace(
      /^(?:(?:calculate|calculates|compute|computes|return|find|finds|get|determine|check|checks|test|whether|if|the) )+/,
      "",
    );
  const build = (
    label: string,
    input: Kind,
    steps: Step[],
    output?: Kind,
    inputs?: Value[],
  ) => ({
    program: pipeline(name ?? label, input, steps, output),
    inputs,
  });
  const nums: Value[] = [0, 1, 2, 5, 8, 11, -1, 2.5];
  if (
    /^(?:factorial|fibonacci)(?: (?:number|of (?:an? |the )?(?:number|integer|n)))?$|^nth fibonacci number$/.test(
      s,
    )
  ) {
    const fact = s.startsWith("factorial");
    return build(
      fact ? "factorial" : "fibonacci",
      "number",
      [fact ? "rangeProduct" : "fibonacci"],
      "number",
      nums,
    );
  }
  if (
    /^(?:(?:an? |the )?(?:number|integer|n) is )?(?:a )?prime(?: number)?$|^primality(?: of a number)?$/.test(
      s,
    )
  )
    return build("isPrime", "number", ["prime"], "boolean", nums);
  const binary = s.match(
    /^(gcd|greatest common (?:divisor|factor)|lcm|least common multiple|lowest common multiple)(?: (?:of|for) (?:two |2 )?(?:numbers|integers))?$/,
  );
  if (binary) {
    const lcm = binary[1][0] === "l",
      a = ref("a"),
      b = ref("b"),
      d = call("gcd", a, b);
    return {
      program: decompose({
        name: name ?? (lcm ? "lcm" : "gcd"),
        params: [
          { id: "a", type: "number" },
          { id: "b", type: "number" },
        ],
        body: [
          { do: "return", value: lcm ? call("commonMultiple", a, b, d) : d },
        ],
      }),
      inputs: [
        [18, 24],
        [0, 0],
        [7, 0],
        [-9, 6],
        [7, 11],
        [1.5, 2],
      ],
    };
  }
  if (
    /^(?:(?:a |the )?(?:string|word|text) is )?(?:a )?palindrome(?: detection)?$/.test(
      s,
    )
  ) {
    const x = ref("value");
    return {
      program: decompose({
        name: name ?? "isPalindrome",
        params: [{ id: "value", type: "string" }],
        body: [
          { do: "return", value: call("sameText", x, call("reverse", x)) },
        ],
      }),
    };
  }
  if (
    /^(?:character frequenc(?:y|ies)|frequency of (?:each )?characters?|count (?:each )?character(?: occurrences)?)(?: in (?:a |the )?string)?$/.test(
      s,
    )
  )
    return build("characterFrequency", "string", ["frequencies"]);
  if (
    /^reverse (?:each word|words in place)(?: in (?:place|(?:a |the )?string))?$/.test(
      s,
    )
  )
    return build("reverseWords", "string", ["reverseTokens"], "string", [
      "",
      "one two",
      "hi  there!",
      "a\tbcd",
      "🌎x",
    ]);
  if (/^reverse words$/.test(s))
    throw Error(
      "Ambiguous reversal. Reverse each word in place or reverse word order?",
    );
  const words = s.match(
    /^count (?:the )?(?:number of )?words (?:longer than|above|with length (?:greater than|above|over)|over) (\w+)(?: (?:characters|letters))?$/,
  );
  if (words)
    return build(
      "countLongWords",
      "string",
      ["wordLengths", ["above", quantity(words[1])], "count"],
      "number",
      ["", "a bb ccc", "alpha  beta", "hello\nworld!"],
    );
  if (
    /^count words (?:above a length threshold|longer than (?:a )?threshold)$/.test(
      s,
    )
  )
    throw Error("Ambiguous length. How many characters should a word exceed?");
  if (
    /^flatten(?:ing)?(?: (?:a |an |the )?(?:nested )?(?:array|list)(?: of numbers)?)?$/.test(
      s,
    )
  )
    return build("flatten", "list", ["flatten"], "number[]", [
      [],
      [1, [2, 3]],
      [[[4]], [], 5],
    ]);
  if (/^group (?:the )?numbers by sign$/.test(s))
    return build("groupBySign", "number[]", ["bySign"]);
  if (
    /^(?:reverse (?:an? |the )?(?:array|numbers)(?: of numbers)?|array reversal)$/.test(
      s,
    )
  )
    return build("reverseArray", "number[]", ["reverseArray"]);
  if (
    /^(?:deduplication|deduplicate(?: (?:an |the )?array)?|remove duplicates(?: from (?:an |the )?array)?)$/.test(
      s,
    )
  )
    return build("deduplicate", "number[]", ["distinct"]);
  if (
    /^(?:sort|sorting)(?: (?:an |the )?(?:array(?: of numbers)?|numbers))?(?: (?:in )?(?:ascending|descending)(?: order)?)?$/.test(
      s,
    )
  )
    return build("sortNumbers", "number[]", [
      s.includes("descending") ? "descending" : "ascending",
    ]);
  const top = s.match(
    /^(?:take |keep |get )?(?:(\w+) (largest|smallest)|(?:top|bottom) (\w+)) (.+)$/,
  );
  if (top && (top[3] || small.includes(top[1]) || /^\d+$/.test(top[1]))) {
    const steps = filters(top[4]);
    if (!steps) return;
    return build("selectNumbers", "number[]", [
      ...steps,
      top[2] === "smallest" || /^(?:take |keep )?bottom /.test(s)
        ? "ascending"
        : "descending",
      ["take", quantity(top[1] ?? top[3])],
    ]);
  }
  const reduce = s.match(/^(average|mean|median|mode)(?: (.+))?$/);
  if (reduce) {
    const label = reduce[1],
      phrase = reduce[2] ?? "";
    const valid = /^(?:of )?(?:only )?(?:valid|finite) numbers$/.test(phrase);
    const steps: Step[] | undefined = valid ? ["finite"] : filters(phrase);
    if (!steps) return;
    if (label === "median") steps.push("ascending", "middle");
    steps.push(label === "mode" ? "mostFrequent" : "mean");
    return build(
      label,
      valid ? "list" : "number[]",
      steps,
      "number",
      valid ? [[], [1, "2", 3, null], [false, "x"], [0, -1, 5]] : undefined,
    );
  }
}
