const aliases: Record<string, string> = {
  creative: "create",
  calculates: "calculate",
  computes: "compute",
  compose: "write",
  construct: "create",
  output: "print",
  display: "print",
  prints: "print",
  says: "say",
  returns: "return",
  adds: "add",
  plus: "add",
  multiplies: "multiply",
  greets: "greet",
  repeats: "repeat",
  bigger: "larger",
  unique: "distinct",
  every: "each",
  total: "sum",
  text: "string",
  list: "array",
};
const verbs =
  "create make build generate write print say return greet add multiply repeat reverse convert uppercase square double triple sum count find check filter increment decrement".split(
    " ",
  );
const vocab = [
  ...new Set([
    ...verbs,
    ...Object.keys(aliases),
    ..."number numbers function array string positive negative odd even largest smallest distinct length".split(
      " ",
    ),
  ]),
];
export function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, c] of [...a].entries()) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++)
      next.push(
        Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(c !== b[j])),
      );
    row = next;
  }
  return row[b.length];
}
export function analyze(raw: string, learned: Record<string, string> = {}) {
  if (raw.length > 12000) throw Error("Unsupported request size.");
  const parts =
    raw.match(
      /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[a-zA-Z_$][\w$]*|-?\d+(?:\.\d+)?|[^\s.,?!]/g,
    ) ?? [];
  if (parts.length > 100) throw Error("Unsupported request length.");
  const words: string[] = [],
    alternatives: string[][] = [],
    ids = new Set<string>();
  // Preserve stage names even when they coincide with a vocabulary alias.
  if (/\bparameters?\b/i.test(raw)) {
    for (const match of raw.matchAll(
      /\b(?:calculates?|computes?)\s+([\w$]+)\s+as\b/gi,
    ))
      ids.add(match[1]);
  }
  let naming = false,
    literal = false,
    declaring = false;
  const tokens = parts.map((original) => {
    let word = original.toLowerCase(),
      pos = "unknown";
    if (literal || /^["']|^-?\d/.test(original)) {
      word = original;
      pos = "literal";
    } else if (
      naming ||
      ids.has(original) ||
      (declaring &&
        !/^(and|that|return|returns|calculates?|computes?)$/.test(word))
    ) {
      if (declaring) ids.add(original);
      word = original;
      pos = "identifier";
      naming = false;
    } else {
      if (/^(named|called)$/.test(word)) naming = true;
      if (/^parameters?$/.test(word)) declaring = true;
      if (/^(?:returns?|calculates?|computes?)$/.test(word)) declaring = false;
      if (
        !/^(multiple|seven|three|five|nine|name|sort|lower|less|only|each|minus|then|into|this|with|that|them|from|true|false|null|first|second|third|fourth|fifth|whether|tests|given|checks|keep|integers|values|upper|reversed|incremented|decremented|minimum|maximum|biggest|integer|times)$/.test(
          word,
        ) &&
        !vocab.includes(word) &&
        !Object.hasOwn(learned, word) &&
        word.length >= 4 &&
        word.length <= 20
      ) {
        const matches = vocab.filter(
          (v) =>
            Math.abs(v.length - word.length) <= 1 &&
            distance(word, v) === 1 &&
            (words.length || verbs.includes(v)),
        );
        if (matches.length) alternatives.push(matches);
        if (matches.length === 1) word = matches[0];
      }
      if (Object.hasOwn(learned, word)) word = learned[word];
      else if (Object.hasOwn(aliases, word)) word = aliases[word];
      pos = verbs.includes(word)
        ? "verb"
        : /^(number|numbers|string|array|function|person|name)$/.test(word)
          ? "noun"
          : /^(negative|positive|odd|even|distinct)$/.test(word)
            ? "adjective"
            : /^(the|a|an|that|it|in|of|and|then|to|by|from|please)$/.test(word)
              ? "connector"
              : "unknown";
      if (word === "say") literal = true;
    }
    words.push(word);
    return { original, word, pos };
  });
  const role = (pos: string) =>
    tokens.filter((t) => t.pos === pos).map((t) => t.word);
  const roles = {
    actions: role("verb"),
    arguments: role("noun"),
    modifiers: role("adjective"),
    names: role("identifier"),
    literals: role("literal"),
    unclassified: role("unknown"),
  };
  return {
    text: words.join(" "),
    tokens,
    roles,
    alternatives,
    confidence: 1 - roles.unclassified.length / Math.max(1, tokens.length),
  };
}
