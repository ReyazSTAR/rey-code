// Built-ins are trusted, fixed operations. The interpreter and emitted JS
// have separate implementations; learned data never supplies source code.
import type { Kind } from "./ir";

function unary<T>(
  input: Kind,
  type: Kind,
  apply: (x: T) => unknown,
  body: string,
) {
  return {
    inputs: [input],
    type,
    apply,
    emit: (x: string) => "((x) => {\n    " + body + "\n  })(" + x + ")",
  };
}
const integer = (x: number) => Number.isSafeInteger(x);
function gcd(a: number, b: number): number | null {
  if (!integer(a) || !integer(b)) return null;
  a = Math.abs(a);
  b = Math.abs(b);
  for (let i = 0; i < 96 && b; i++) [a, b] = [b, a % b];
  return b ? null : a;
}

export const operations = {
  recurrence: {
    inputs: ["number", "number", "number", "number", "number"],
    type: "number",
    apply: (n: number, a: number, b: number, p: number, q: number) => {
      if (!integer(n) || n < 0 || n > 78) return null;
      for (let i = 0; i < n; i++) [a, b] = [b, p * b + q * a];
      return integer(a) ? a : null;
    },
    emit: (
      n: string,
      a: string,
      b: string,
      p: string,
      q: string,
    ) => `((n, a, b) => {
    if (!Number.isInteger(n) || n < 0 || n > 78) return null;
    function step(k, u, v, fuel) {
      if (k === 0) return Number.isSafeInteger(u) ? u : null;
      if (fuel === 0) throw new RangeError("Recursion limit");
      return step(k - 1, v, ${p} * v + ${q} * u, fuel - 1);
    }
    return step(n, a, b, 78);
  })(${n}, ${a}, ${b})`,
  },
  rangeProduct: unary(
    "number",
    "number",
    (x: number) => {
      if (!integer(x) || x < 0 || x > 170) return null;
      let product = 1;
      for (let i = 2; i <= x; i++) product *= i;
      return product;
    },
    `if (!Number.isInteger(x) || x < 0 || x > 170) return null;
    function product(n, depth) {
      if (depth > 170) throw new RangeError("Recursion limit");
      return n < 2 ? 1 : n * product(n - 1, depth + 1);
    }
    return product(x, 0);`,
  ),
  fibonacci: unary(
    "number",
    "number",
    (x: number) => {
      if (!integer(x) || x < 0 || x > 78) return null;
      function step(n: number, a: number, b: number): number {
        return n === 0 ? a : step(n - 1, b, a + b);
      }
      return step(x, 0, 1);
    },
    `if (!Number.isInteger(x) || x < 0 || x > 78) return null;
    let a = 0, b = 1;
    for (let i = 0; i < x; i++) [a, b] = [b, a + b];
    return a;`,
  ),
  prime: unary(
    "number",
    "boolean",
    (x: number) => {
      if (!integer(x) || x < 2) return false;
      if (x > 16777216) return null;
      for (let d = 2; d * d <= x; d++) if (x % d === 0) return false;
      return true;
    },
    `if (!Number.isSafeInteger(x) || x < 2) return false;
    if (x > 16777216) return null;
    if (x % 2 === 0) return x === 2;
    for (let i = 3; i <= Math.sqrt(x); i += 2) if (x % i === 0) return false;
    return true;`,
  ),
  gcd: {
    inputs: ["number", "number"],
    type: "number",
    apply: gcd,
    emit: (a: string, b: string) => `((a, b) => {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return null;
    function reduce(x, y, fuel) {
      if (fuel === 0) return null;
      return y === 0 ? Math.abs(x) : reduce(y, x % y, fuel - 1);
    }
    return reduce(a, b, 96);
  })(${a}, ${b})`,
  },
  commonMultiple: {
    inputs: ["number", "number", "number"],
    type: "number",
    apply: (a: number, b: number, d: number | null) => {
      if (d === null) return null;
      const x = d === 0 ? 0 : Math.abs((a / d) * b);
      return integer(x) ? x : null;
    },
    emit: (a: string, b: string, d: string) => `((a, b, d) => {
    if (d === null) return null;
    const m = d === 0 ? 0 : Math.abs(a / d * b);
    return Number.isSafeInteger(m) ? m : null;
  })(${a}, ${b}, ${d})`,
  },
  reverseArray: unary(
    "number[]",
    "number[]",
    (x: number[]) => x.slice().reverse(),
    `const stack = x.slice(), result = [];
    while (stack.length) result.push(stack.pop());
    return result;`,
  ),
  middle: unary(
    "number[]",
    "number[]",
    (x: number[]) =>
      x.slice(Math.floor((x.length - 1) / 2), Math.floor(x.length / 2) + 1),
    `const i = Math.floor(x.length / 2);
    return x.length % 2 ? [x[i]] : x.slice(i - 1, i + 1);`,
  ),
  mean: unary(
    "number[]",
    "number",
    (x: number[]) =>
      x.length ? x.reduce((a, b) => a + b, 0) / x.length : null,
    `if (!x.length) return null;
    let total = 0;
    for (const n of x) total += n;
    return total / x.length;`,
  ),
  take: {
    inputs: ["number[]", "number"],
    type: "number[]",
    apply: (a: number[], n: number) => a.slice(0, n),
    emit: (a: string, n: string) => a + ".slice(0, " + n + ")",
  },
  finite: unary(
    "list",
    "number[]",
    (x: unknown[]) => x.filter(Number.isFinite),
    "return x.filter(n => typeof n === 'number' && Number.isFinite(n));",
  ),
  flatten: unary(
    "list",
    "number[]",
    (x: unknown[]) => {
      let fuel = 512;
      const result: number[] = [];
      function visit(a: unknown[], depth: number) {
        if (depth > 16) throw RangeError("Nesting limit");
        for (const v of a) {
          if (--fuel < 0) throw RangeError("Collection limit");
          if (Array.isArray(v)) visit(v, depth + 1);
          else if (typeof v === "number" && Number.isFinite(v)) result.push(v);
          else throw TypeError("Expected nested numbers");
        }
      }
      visit(x, 0);
      return result;
    },
    `const result = [], stack = [[x, 0]];
    let fuel = 512;
    while (stack.length) {
      const [items, depth] = stack.pop();
      if (depth > 16) throw new RangeError("Nesting limit");
      if (!Array.isArray(items)) { result.push(items); continue; }
      for (let i = items.length - 1; i >= 0; --i) {
        if (--fuel < 0) throw new RangeError("Collection limit");
        const item = items[i];
        if (!Array.isArray(item) && !Number.isFinite(item)) throw new TypeError("Expected nested numbers");
        stack.push([item, depth + Number(Array.isArray(item))]);
      }
    }
    return result;`,
  ),
  histogram: unary(
    "number[]",
    "histogram",
    (x: number[]) => {
      const counts = new Map<number, number>();
      for (const k of x) counts.set(k, (counts.get(k) ?? 0) + 1);
      return counts;
    },
    `const counts = new Map();
    for (const n of x) counts.set(n, (counts.get(n) || 0) + 1);
    return counts;`,
  ),
  mostFrequent: unary(
    "histogram",
    "number",
    (x: Map<number, number>) => {
      const max = Math.max(...x.values());
      return [...x.keys()].find((k) => x.get(k) === max) ?? null;
    },
    `let best = null, max = 0;
    for (const [n, count] of x) {
      if (count > max) { max = count; best = n; }
    }
    return best;`,
  ),
  bySign: unary(
    "number[]",
    "record",
    (x: number[]) => ({
      negative: x.filter((n) => n < 0),
      zero: x.filter((n) => n === 0),
      positive: x.filter((n) => n > 0),
    }),
    `const groups = { negative: [], zero: [], positive: [] };
    for (const n of x) groups[n < 0 ? "negative" : n > 0 ? "positive" : "zero"].push(n);
    return groups;`,
  ),
  frequencies: unary(
    "string",
    "record",
    (s: string) => {
      const counts = new Map<string, number>();
      for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
      return Object.fromEntries(counts);
    },
    `const counts = {};
    for (const c of x) counts[c] = (counts[c] || 0) + 1;
    return counts;`,
  ),
  sameText: {
    inputs: ["string", "string"],
    type: "boolean",
    apply: (a: string, b: string) => a === b,
    emit: (a: string, b: string) => "(" + a + " === " + b + ")",
  },
  tokens: unary(
    "string",
    "tokens",
    (s: string) => s.match(/\s+|\S+/gu) ?? [],
    String.raw`return x.split(/(\s+)/u).filter(Boolean);`,
  ),
  reverseTokens: unary(
    "tokens",
    "tokens",
    (a: string[]) =>
      a.map((w) => (/^\s/u.test(w) ? w : [...w].reverse().join(""))),
    String.raw`const queue = x.slice(), out = [];
    for (let head = 0; head < queue.length; head++) {
      const word = queue[head];
      out.push(/^\s/u.test(word) ? word : Array.from(word).reverse().join(""));
    }
    return out;`,
  ),
  joinTokens: unary(
    "tokens",
    "string",
    (a: string[]) => a.join(""),
    'return x.join("");',
  ),
  wordLengths: unary(
    "tokens",
    "number[]",
    (a: string[]) => a.filter((w) => w.trim()).map((w) => [...w].length),
    "return x.filter(w => w.trim()).map(w => Array.from(w).length);",
  ),
  above: {
    inputs: ["number[]", "number"],
    type: "number[]",
    apply: (a: number[], n: number) => a.filter((v) => v > n),
    emit: (a: string, n: string) => a + ".filter(v => v > " + n + ")",
  },
} satisfies Record<
  string,
  {
    inputs: Kind[];
    type: Kind;
    apply: (...args: any[]) => unknown;
    emit: (...args: string[]) => string;
  }
>;

export const domains: Partial<Record<keyof typeof operations, string>> = {
  rangeProduct:
    "Integer from 0 through 170. Larger or invalid inputs return null. Results use JavaScript number precision.",
  fibonacci:
    "Zero-based index from 0 through 78. Out-of-range inputs return null.",
  recurrence:
    "Zero-based index from 0 through 78. Unsafe integer results return null.",
  prime: "Integer tests through 16,777,216. Larger safe integers return null.",
  gcd: "Two safe integers. The result is nonnegative and gcd(0, 0) is 0.",
  commonMultiple: "Unsafe integer results return null.",
  mean: "An empty collection returns null.",
  mostFrequent:
    "First occurrence breaks ties. An empty collection returns null.",
  flatten:
    "Nested numbers only. At most 16 nested levels and 512 total elements.",
  finite: "Only finite numbers at the top level are included.",
  tokens: "Whitespace separates words. Length counts Unicode code points.",
  sameText: "Exact comparison including case, spaces and punctuation.",
};
