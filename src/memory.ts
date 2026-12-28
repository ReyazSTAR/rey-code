import { show, type Plan } from "./ir";
import type { Solution } from "./search";
export type Entry = Solution & { prompt: string; hits: number; at: number };
export const budget = 100_000_000;
export const bytes = (v: unknown) => new TextEncoder().encode(show(v)).length;
export const key = (plan: Plan) => show([plan.input, plan.ops, plan.program]);
export function remember(list: Entry[], s: Solution, prompt: string) {
  const same = (e: Entry) => key(e.plan) === key(s.plan);
  const next = [
    { ...s, prompt, hits: (list.find(same)?.hits ?? 0) + 1, at: Date.now() },
    ...list.filter((e) => !same(e)),
  ];
  while (
    next.length > 512 ||
    bytes(next) > Math.min(budget - 200000, 12_000_000)
  ) {
    let victim = 1;
    for (let i = 2; i < next.length; i++)
      if (next[i].hits <= next[victim].hits) victim = i;
    next.splice(victim, 1);
  }
  return next;
}
export function storage(write?: Entry[]): Promise<Entry[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("rey-code", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("memory");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("memory", write ? "readwrite" : "readonly"),
        store = tx.objectStore("memory");
      const req = write ? store.put(write, "verified") : store.get("verified");
      tx.oncomplete = () => {
        db.close();
        resolve(write ?? req.result ?? []);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
