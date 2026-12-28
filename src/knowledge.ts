import { patternKey, type Abstraction } from "./abstractions";
import { graph, type Plan } from "./ir";
import { parse } from "./parser";
import { bytes } from "./memory";

type Rule = { word: string; op: string | null };
export function fresh() {
  return {
    version: 2,
    reuse: true,
    rules: [] as Abstraction[],
    previousRules: undefined as Abstraction[] | undefined,
    changes: [] as Rule[],
    counts: { command: [0, 0], examples: [0, 0], repair: [0, 0] },
    failures: [] as string[],
    corrections: [] as string[],
    links: [] as string[],
  };
}
export type Knowledge = ReturnType<typeof fresh>;
export function vocabulary(k: Knowledge) {
  const words: Record<string, string> = Object.create(null);
  for (const { word, op } of k.changes)
    if (op) words[word] = op;
    else delete words[word];
  return words;
}
export function propose(s: string) {
  const m = s.match(
    /^when i say\s+["']?([a-z]{2,32})["']?\s*,?\s*i mean (.+)$/i,
  );
  if (!m) return;
  const word = m[1].toLowerCase(),
    ops = parse(m[2]).plan?.ops;
  if (
    ops?.length !== 1 ||
    !Object.hasOwn(graph, ops[0]) ||
    !allowed(word, ops[0])
  )
    throw Error("Unsupported mapping. Use a new word for one primitive.");
  return { word, op: ops[0] };
}
function allowed(word: string, op: string | null) {
  return (
    /^[a-z]{2,32}$/.test(word) &&
    !Object.hasOwn(graph, word) &&
    !/^(constructor|prototype|return|print|say|then|and|it|not|no|yes|function|number|string|array|if|while|false|true|null)$/.test(
      word,
    ) &&
    (op === null || (Object.hasOwn(graph, op) && /^[a-z]+$/.test(op)))
  );
}
export function revise(k: Knowledge, rule: Rule) {
  if (!allowed(rule.word, rule.op)) throw Error("Unsupported vocabulary");
  if ((vocabulary(k)[rule.word] ?? null) === rule.op) return;
  if (k.changes.length >= 256)
    throw Error("Vocabulary history full. Export or undo a change.");
  k.changes.push(rule);
}
export function imported(raw: string) {
  if (raw.length > 50000) throw Error("Unsupported import size");
  const data = JSON.parse(raw),
    k = fresh();
  if (data.version !== 2 || !Array.isArray(data.changes))
    throw Error("Unsupported vocabulary format");
  for (const { word, op } of data.changes) {
    if (typeof word !== "string" || !(typeof op === "string" || op === null))
      throw Error("Unsupported vocabulary");
    revise(k, { word, op });
  }
  return k.changes;
}
export function record(
  k: Knowledge,
  strategy: keyof Knowledge["counts"],
  prompt: string,
  plan?: Plan,
  repair?: string,
) {
  k.counts[strategy][plan ? 0 : 1]++;
  function push(list: string[], v: string) {
    if (!list.includes(v)) list.unshift(v);
    list.splice(64);
  }
  if (!plan) push(k.failures, prompt.slice(0, 256));
  if (repair) push(k.corrections, repair);
  plan?.ops.slice(1).forEach((o, i) => push(k.links, plan.ops[i] + " → " + o));
}
export function knowledge(write?: Knowledge): Promise<Knowledge> {
  return new Promise((resolve, reject) => {
    if (write && bytes(write) > 200000) return reject(Error("Knowledge limit"));
    const open = indexedDB.open("rey-code", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("memory");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("memory", write ? "readwrite" : "readonly"),
        store = tx.objectStore("memory");
      const req = write
        ? store.put(write, "learning-v2")
        : store.get("learning-v2");
      tx.oncomplete = () => {
        db.close();
        resolve(write ?? { ...fresh(), ...req.result });
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export function changeRules(k: Knowledge, next: Abstraction[]) {
  if (
    next.length > 12 ||
    new Set(next.map(patternKey)).size !== next.length ||
    bytes(next) > 40000
  )
    return false;
  k.previousRules = k.rules;
  k.rules = next;
  return true;
}
export function undoRules(k: Knowledge) {
  if (!k.previousRules) return;
  k.rules = k.previousRules;
  k.previousRules = undefined;
}
