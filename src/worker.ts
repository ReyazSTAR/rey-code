import { discover } from "./discover";
import { parse } from "./parser";
import { show } from "./ir";
import { run } from "./search";
self.onmessage = ({ data }) => {
  try {
    if (Array.isArray(data.entries)) {
      const verified = [];
      const started = performance.now();
      for (const entry of data.entries) {
        if (performance.now() - started > 7000) break;
        if (typeof entry?.prompt !== "string") continue;
        try {
          const task = parse(entry.prompt, undefined, data.mapping);
          const r = run(
            { task, memory: [], skip: 0, mode: data.mode },
            () => {},
          );
          if ("solution" in r && show(r.solution.plan) === show(entry.plan))
            verified.push({ prompt: entry.prompt, solution: r.solution });
        } catch {
          /* An unrecognized prompt cannot restore a program. */
        }
      }
      self.postMessage(verified);
      return;
    }
    const result = run(data, (n) => self.postMessage(n));
    const discovered =
      "solution" in result ? discover(data, result.solution) : undefined;
    self.postMessage({ ...result, discovered });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
