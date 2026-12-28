import type { Abstraction } from "./abstractions";
import { dependencies } from "./goals";
import {
  knowledge,
  changeRules,
  undoRules,
  fresh,
  vocabulary,
  propose,
  revise,
  record,
  imported,
} from "./knowledge";
import { edit } from "./conversation";
import { tree } from "./ir";
import "@fontsource-variable/inter/index.css";
import "@fontsource/jetbrains-mono/400.css";
import "./style.css";
import {
  createIcons,
  MessageSquare,
  Files,
  BrainCircuit,
  ChartNoAxesColumn,
  FolderClosed,
  Gauge,
  ChevronDown,
  Settings,
  CircleHelp,
  History,
  SquarePen,
  Lightbulb,
  ArrowUp,
  Copy,
  Download,
  Play,
  FlaskConical,
  Terminal,
  Monitor,
  ChevronsUpDown,
  X,
  Check,
  ChevronRight,
  FileCode2,
  Cpu,
  CircleCheck,
  ArrowUpRight,
} from "lucide";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { oneDark } from "@codemirror/theme-one-dark";
import { parse } from "./parser";
import {
  graph,
  show,
  kind,
  valid,
  validList,
  resultValue,
  type Plan,
} from "./ir";
import {
  modes,
  type Mode,
  type Job,
  type Result,
  type Solution,
} from "./search";
import { remember, storage, bytes, type Entry } from "./memory";
import { execute } from "./runner";
let awaitingName = false;
let learned = fresh(),
  proposed: ReturnType<typeof propose>;
const versions: Solution[] = [];
const persist = () =>
  knowledge(learned).catch(() =>
    message("Learning is available for this session only."),
  );
const icons = () =>
  createIcons({
    icons: {
      MessageSquare,
      Files,
      BrainCircuit,
      ChartNoAxesColumn,
      FolderClosed,
      Gauge,
      ChevronDown,
      Settings,
      CircleHelp,
      History,
      SquarePen,
      Lightbulb,
      ArrowUp,
      Copy,
      Download,
      Play,
      FlaskConical,
      Terminal,
      Monitor,
      ChevronsUpDown,
      X,
      Check,
      ChevronRight,
      FileCode2,
      Cpu,
      CircleCheck,
      ArrowUpRight,
    },
  });
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const on = (s: string, fn: () => void) => ($(s).onclick = fn);
const esc = (s: unknown) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const icon = (s: string) => '<i data-lucide="' + s + '"></i>';
const chat = $("#chat"),
  other = $("#other"),
  dialog = document.querySelector("dialog")!,
  input = document.querySelector("textarea")!;
let memory: Entry[] = [],
  current: Solution | undefined,
  context: Plan | undefined,
  mode: Mode = "Balanced",
  page = "Agent",
  tab = "Tests",
  logs: string[] = [],
  actual: unknown[] = [],
  elapsed = 0,
  attempts = 0,
  runs = 0,
  execs = 0,
  reuses = 0,
  failures = 0;
let failed = false;
let worker: Worker | undefined,
  pending: { prompt: string; job: Job } | undefined,
  timer: number,
  runnerId = 0;
const editor = new EditorView({
  parent: $("#editor"),
  extensions: [
    lineNumbers(),
    history(),
    keymap.of([...defaultKeymap, ...historyKeymap]),
    javascript(),
    oneDark,
    highlightActiveLine(),
    EditorView.updateListener.of((u) => {
      const pos = u.state.selection.main.head,
        line = u.state.doc.lineAt(pos);
      $("#cursor").textContent =
        "Ln " + line.number + ", Col " + (pos - line.from + 1);
      if (u.docChanged && current) {
        $("#dirty").textContent =
          u.state.doc.toString() === current.source ? "" : "●";
        runnerId++;
        failed = false;
        logs = [];
        actual = [];
        elapsed = 0;
        render();
      }
    }),
  ],
});
const code = () => editor.state.doc.toString();
function modal(title: string, body: string) {
  $("dialog strong").textContent = title;
  $("#contents").innerHTML = body;
  dialog.showModal();
  icons();
}
on("#close", () => dialog.close());
const samples = [
  "Create a function that adds two numbers.",
  "Print the numbers from 1 to 10.",
  "Find the second largest distinct number in an array.",
  "inputs: [2,3] → 6; [4,5] → 20; [1,1] → 1",
  'When I say "shout", I mean convert text to uppercase.',

  "Sum all positive numbers in an array.",
  "Create a function that doubles a number.",
  "Check whether a number is even.",
  "Find the largest number in an array.",
  "Reverse a string.",
  "Sum positive even numbers in an array then double the result.",
  "Build a function named checkout with parameters qty and price calculate subtotal as qty times price then calculate discount as subtotal times 0.1 then return subtotal minus discount.",
  "2 → 5; 3 → 7; -1 → -1",
];
function examples() {
  modal(
    "Try a request",
    "<p>Choose a prompt to edit. Use “then” to combine operations or continue a conversation.</p>" +
      samples
        .map(
          (s, i) =>
            '<button data-sample="' +
            i +
            '">' +
            s +
            icon("arrow-up-right") +
            "</button>",
        )
        .join("") +
      "<p>Examples use JSON values separated by arrows. Supply at least two distinct inputs. The first matching program may generalize differently than you intend.</p><p>Available operations</p>" +
      Object.values(graph)
        .map((e) => esc(e.description))
        .join(" · "),
  );
  document.querySelectorAll<HTMLElement>("[data-sample]").forEach(
    (b) =>
      (b.onclick = () => {
        input.value = samples[+b.dataset.sample!];
        dialog.close();
        navigate("Agent");
        input.focus();
      }),
  );
}
on("#examples", examples);
on("#help", examples);
function settings() {
  modal(
    "Compute budget",
    Object.entries(modes)
      .map(
        ([m, [n, t]]) =>
          '<button data-mode="' +
          m +
          '">' +
          m +
          "<small>" +
          (isFinite(n) ? n + " candidates · " + t + " ms" : "No soft limit") +
          "</small>" +
          (mode === m ? icon("check") : "") +
          "</button>",
      )
      .join("") +
      "<p>Per search or resume. Pipeline search stops at depth 6. Typed example search explores up to 1,800 transitions, with up to 160 states per layer. Numeric expression search uses up to 8,000 expansions. All modes pause after 5,000 stagnant candidates or a 30 second timeout. Edited code has a separate 1.8 second timeout.</p><p>Knowledge budget 100 MB · Working memory target 128 MB. Browser heap limits cannot be guaranteed.</p>",
  );
  document.querySelectorAll<HTMLElement>("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.mode as Mode;
        $("#mode span").textContent = mode;
        dialog.close();
      }),
  );
}
on("#mode", settings);
on("#settings", settings);
function searchWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
}
function inspect(s: Solution, open = false) {
  const a = s.analysis;
  const section = (title: string, data: unknown) =>
    "<details" +
    (open ? " open" : "") +
    "><summary>" +
    title +
    "</summary><pre>" +
    esc(JSON.stringify(data, null, 2)) +
    "</pre></details>";
  return (
    '<div class="inspect">Supported · ' +
    s.actual.length +
    " checks" +
    (a
      ? section(
          "Interpretation · " + Math.round(a.confidence * 100) + "% recognized",
          a,
        )
      : "") +
    (s.abstraction ? section("Learned operation", s.abstraction) : "") +
    (s.goal
      ? section("Goal and search evidence", {
          origin: s.origin,
          builtins: s.builtins,
          ...s.goal,
          ...s.work,
        })
      : "") +
    section("Task decomposition", dependencies(s.plan)) +
    section("AST", s.plan.program ?? tree(s.plan)) +
    section("Candidate comparison", s.comparison ?? []) +
    section(
      "Execution",
      s.pairs.map(([input, expected], i) => ({
        input,
        expected,
        actual: s.actual[i],
      })),
    ) +
    (s.repair
      ? section("Repair", { failure: s.diagnostic, change: s.repair })
      : "") +
    "</div>"
  );
}
function replay(
  entries: unknown[],
  mapping: Record<string, string>,
): Promise<{ prompt: string; solution: Solution }[]> {
  return new Promise((resolve, reject) => {
    const checker = searchWorker();
    const stop = () => {
      clearTimeout(timeout);
      checker.terminate();
    };
    const timeout = setTimeout(() => {
      stop();
      reject(Error("Import timed out"));
    }, 10000);
    checker.onerror = () => {
      stop();
      reject(Error("Import failed"));
    };
    checker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    checker.postMessage({ entries, mapping, mode });
  });
}
function manage() {
  const words = Object.entries(vocabulary(learned));
  other.insertAdjacentHTML(
    "afterbegin",
    `<section class="inspect"><h3>Learned operations · ${learned.rules.length}</h3>
    <button id="reuse">Learning and reuse · ${learned.reuse ? "On" : "Off"}</button>
    <button id="undoRule" ${learned.previousRules ? "" : "disabled"}>Undo last operation change</button>
    <p>Try three different constants, such as “multiply each number by 4”, then 5 and 6. Patterns must reduce the number of candidates checked in a trial. Reuse applies to example searches.</p>` +
      learned.rules
        .map(
          (
            r,
            i,
          ) => `<details><summary>${esc(r.id)} v${r.version} · ${esc(r.ops.join(" → "))} · ${r.cost.without} → ${r.cost.with} trial candidates</summary>
    <pre>${esc(JSON.stringify(r, null, 2))}</pre>
    <button data-delete-rule="${i}">Delete operation</button></details>`,
        )
        .join("") +
      "<h3>Vocabulary</h3>" +
      words
        .map(
          ([w, op], i) =>
            '<button data-forget="' +
            i +
            '">' +
            esc(w) +
            " → " +
            esc(op) +
            " · Delete</button>",
        )
        .join("") +
      '<button id="rollback">Undo vocabulary change</button><button id="export">Export knowledge</button><label>Import knowledge <input type="file" id="import" accept=".json"></label><button id="erase">Forget all knowledge</button>' +
      "<details><summary>Strategies · [success, failure] and history</summary><pre>" +
      esc(
        JSON.stringify(
          { ...learned, rules: undefined, previousRules: undefined },
          null,
          2,
        ),
      ) +
      "</pre></details>" +
      "<details><summary>Conversation versions</summary>" +
      versions
        .map(
          (v, i) =>
            '<button data-version="' +
            i +
            '">' +
            (i + 1) +
            " · " +
            esc(v.name) +
            "</button>",
        )
        .join("") +
      "</details></section>",
  );
  const refresh = () => {
    void persist();
    controls();
    navigate(page);
  };
  on("#reuse", () => {
    learned.reuse = !learned.reuse;
    refresh();
  });
  on("#undoRule", () => {
    undoRules(learned);
    refresh();
  });
  other.querySelectorAll<HTMLElement>("[data-delete-rule]").forEach(
    (b) =>
      (b.onclick = () => {
        changeRules(
          learned,
          learned.rules.filter((_, i) => i !== Number(b.dataset.deleteRule)),
        );
        refresh();
      }),
  );
  other.querySelectorAll<HTMLElement>("[data-forget]").forEach(
    (b) =>
      (b.onclick = () => {
        revise(learned, { word: words[+b.dataset.forget!][0], op: null });
        refresh();
      }),
  );
  other.querySelectorAll<HTMLElement>("[data-version]").forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.version!,
          v = versions[i];
        versions.splice(i);
        openFile(v);
        context = v.plan;
        navigate("Editor");
      }),
  );
  on("#rollback", () => {
    learned.changes.pop();
    refresh();
  });
  on("#erase", () => {
    if (confirm("Delete saved solutions, vocabulary and learning history?")) {
      memory = [];
      versions.length = 0;
      learned = fresh();
      void storage([]);
      refresh();
    }
  });
  on("#export", () => {
    const a = document.createElement("a");
    a.download = "rey-knowledge.json";
    a.href = URL.createObjectURL(new Blob([show({ ...learned, memory })]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const field = other.querySelector<HTMLInputElement>("#import")!;
  field.onchange = async () => {
    try {
      const file = field.files?.[0];
      if (!file) return;
      if (file.size > 16000000) throw Error("Import too large");
      const data = JSON.parse(await file.text());
      const changes = imported(
        show({ version: data.version, changes: data.changes }),
      );
      const next = structuredClone(learned);
      changes.forEach((r) => revise(next, r));
      const entries = Array.isArray(data.memory)
        ? data.memory.slice(0, 512)
        : [];
      if (
        !confirm(
          "Merge " +
            changes.length +
            " vocabulary revisions and recheck " +
            entries.length +
            " prompts? Imported code is ignored.",
        )
      )
        return;
      const original = learned,
        revision = show(learned);
      const restored = entries.length
        ? await replay(entries, vocabulary(next))
        : [];
      if (original !== learned || revision !== show(learned))
        throw Error("Knowledge changed. Retry import.");
      for (const { solution, prompt } of restored.reverse())
        memory = remember(memory, solution, prompt);
      learned = next;
      refresh();
      await storage(memory);
      alert(
        "Reverified " +
          restored.length +
          " of " +
          entries.length +
          " programs. Context-dependent or unmatched plans were skipped.",
      );
    } catch (e) {
      alert(String(e));
    }
  };
}
function navigate(next: string) {
  page = next;
  document.body.classList.toggle("editing", page === "Editor");
  document
    .querySelectorAll<HTMLElement>("[data-page]")
    .forEach((b) => b.classList.toggle("selected", b.dataset.page === page));
  const agent = page === "Agent" || page === "Editor";
  $("#heading").textContent = agent ? "Agent" : page;
  chat.hidden = $("#compose").hidden = !agent;
  other.hidden = agent;
  if (agent) {
    chat.scrollTop = chat.scrollHeight;
    editor.requestMeasure();
    return;
  }
  if (page === "Performance") {
    const heap = (
      performance as Performance & { memory?: { usedJSHeapSize: number } }
    ).memory;
    other.innerHTML =
      "<p>This session</p>" +
      Object.entries({
        "Completed searches": runs,
        "Candidates evaluated": attempts,
        "Programs executed by search": execs,
        "Searches without a match": failures,
        "Verified memory hits": reuses,
        "Stored solutions": memory.length,
        "Knowledge bytes": bytes(memory) + bytes(learned),
        "Estimated JS heap": heap
          ? (heap.usedJSHeapSize / 1e6).toFixed(1) + " MB"
          : "Unavailable",
      })
        .map(
          ([k, v]) =>
            '<div class="stat">' + k + "<strong>" + v + "</strong></div>",
        )
        .join("") +
      '<p>Search counts exclude interrupted work. Knowledge size uses UTF-8 JSON. Heap readings are browser estimates at panel open and may exclude workers or include other tabs.</p><button id="budget">Compute settings</button>';
    on("#budget", settings);
    return;
  }
  other.innerHTML =
    "<p>" +
    (page === "Files"
      ? "Verified JavaScript files"
      : "Verified solutions · " + memory.length) +
    "</p>" +
    memory
      .map(
        (e, i) =>
          '<button data-entry="' +
          i +
          '"><span class="js">JS</span><span>' +
          esc(e.name) +
          ".js" +
          (page === "Knowledge"
            ? "<small>" +
              esc(e.plan.ops.join(" → ") || "identity") +
              " · verified " +
              e.hits +
              " times</small>"
            : "") +
          "</span></button>",
      )
      .join("") +
    (memory.length ? "" : "No verified solutions yet.");
  other.querySelectorAll<HTMLElement>("button").forEach(
    (b) =>
      (b.onclick = () => {
        const e = memory[+b.dataset.entry!];
        openFile(e);
        context = e.plan;
        navigate("Editor");
      }),
  );
  if (page === "Knowledge") manage();
}
document
  .querySelectorAll<HTMLElement>("[data-page]")
  .forEach((b) => (b.onclick = () => navigate(b.dataset.page!)));
on("#workspace", () => navigate("Files"));
on("#history", () => navigate("Knowledge"));
on("#file", () => navigate("Files"));
function openFile(s: Solution, time = 0) {
  runnerId++;
  failed = false;
  current = s;
  $("#filename").textContent = s.name + ".js";
  editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: s.source },
    selection: { anchor: 0 },
  });
  $("#dirty").textContent = "";
  actual = s.actual;
  elapsed = time;
  logs = [
    "Loaded " + s.name + ".js",
    ...actual.map(
      (v, i) => s.name + "(" + show(s.pairs[i][0]) + ") → " + show(v),
    ),
  ];
  selectTab("Tests");
}
function selectTab(t: string) {
  tab = t;
  document
    .querySelectorAll<HTMLElement>("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  render();
}
document
  .querySelectorAll<HTMLElement>("[data-tab]")
  .forEach((b) => (b.onclick = () => selectTab(b.dataset.tab!)));
on("#expand", () => $("#panel").classList.toggle("large"));
function render() {
  const out = $("#output"),
    s = current;
  if (!s) return;
  const pass = actual.map(
    (v, i) => resultValue(v) && show(v) === show(s.pairs[i]?.[1]),
  );
  $("#repair").hidden = !failed && !pass.includes(false);
  $("#count").textContent = actual.length
    ? pass.filter(Boolean).length + "/" + s.pairs.length
    : "";
  $("#count").classList.toggle("red", pass.includes(false));
  $("#timing").textContent = elapsed ? elapsed.toFixed(2) + " ms" : "";
  if (tab === "Console") {
    out.innerHTML = "<pre>" + esc(logs.join("\n")) + "</pre>";
    return;
  }
  if (tab === "Preview") {
    out.innerHTML =
      "<label>Try " +
      esc(s.name) +
      ' with a JSON input</label><div class="try"><input aria-label="Preview input"><button id="try">Evaluate</button></div><pre></pre>';
    const field = out.querySelector("input")!;
    field.value = show(s.pairs[0][0]);
    on("#try", () => run(field.value));
    return;
  }
  out.innerHTML = actual.length
    ? "<table><thead><tr><th>Input</th><th>Expected</th><th>Actual</th><th>Status</th></tr></thead><tbody>" +
      s.pairs
        .map(
          ([x, y], i) =>
            "<tr><td>" +
            esc(show(x)?.replaceAll(",", ", ")) +
            "</td><td>" +
            esc(show(y)) +
            "</td><td>" +
            esc(show(actual[i])) +
            '</td><td class="' +
            (pass[i] ? "green" : "red") +
            '">' +
            icon(pass[i] ? "circle-check" : "x") +
            (pass[i] ? "Passed" : "Failed") +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table>"
    : "<p>Run the current code to verify your changes.</p>";
  icons();
}
async function run(value?: string) {
  if (!current) return;
  const id = ++runnerId,
    start = performance.now(),
    preview = value !== undefined;
  try {
    const x = preview ? JSON.parse(value) : null;
    if (
      preview &&
      (current.plan.input === "list"
        ? !validList(x)
        : !valid(x) || kind(x) !== current.plan.input)
    )
      throw Error("Expected " + current.plan.input);
    const arity = current.plan.program?.params.length ?? 1;
    if (preview && arity > 1 && x.length !== arity)
      throw Error("Expected " + arity + " arguments");
    const r = await execute(
      code(),
      current.name,
      preview ? [x] : current.pairs.map((p) => p[0]),
      current.plan.program?.params.length,
    );
    if (id !== runnerId) return;
    if (
      !r.actual.every(resultValue) ||
      r.actual.length !== (preview ? 1 : current.pairs.length)
    )
      throw Error(
        "Expected a finite scalar, null, numeric array or bounded dictionary for each result.",
      );
    if (preview) {
      if (tab !== "Preview") return;
      $("#output pre").textContent = "→ " + show(r.actual[0]);
      return;
    }
    failed = false;
    elapsed = performance.now() - start;
    actual = r.actual;
    logs = [...r.logs, ...actual.map((v) => "→ " + show(v))];
    selectTab("Tests");
  } catch (e) {
    if (id !== runnerId) return;
    if (preview) {
      if (tab === "Preview") $("#output pre").textContent = String(e);
    } else {
      failed = true;
      actual = [];
      elapsed = 0;
      logs = [String(e)];
      selectTab("Console");
    }
  }
}
on("#run", () => run());
on("#repair", () => {
  if (!current || worker) return;
  const { plan, pairs } = current;
  navigate("Agent");
  const prompt = "Repair " + current.name + ".js and rerun its tests.";
  message(prompt, true);
  pending = {
    prompt,
    job: {
      task: { plan, input: plan.input, pairs },
      failure: {
        source: code().slice(0, 12001),
        actual: actual as Solution["actual"],
        error: failed ? logs[0] : undefined,
      },
      mode,
      skip: 0,
      memory: memory.map((e) => e.plan),
    },
  };
  start();
});
on("#copy", async () => {
  try {
    await navigator.clipboard.writeText(code());
    $("#status").textContent = "Copied";
  } catch {
    editor.focus();
    editor.dispatch({
      selection: { anchor: 0, head: editor.state.doc.length },
    });
  }
});
on("#download", () => {
  const a = document.createElement("a");
  a.download = $("#filename").textContent!;
  a.href = URL.createObjectURL(new Blob([code()]));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
function message(html: string, user = false) {
  const div = document.createElement("div");
  div.className = user ? "user" : "reply";
  div.innerHTML =
    (user
      ? ""
      : '<div class="author"><img width="23" src="/mark.svg" alt="">Rey Code</div>') +
    html;
  chat.append(div);
  while (chat.children.length > 60) chat.firstChild!.remove();
  icons();
  chat.scrollTop = chat.scrollHeight;
  return div;
}
function controls() {
  $("#stop").hidden = !worker;
  $("#send").hidden = !!worker;
  $("#resume").hidden = !!worker || !pending;
  $("#repair").toggleAttribute("disabled", !!worker);
  $("#status").textContent = worker
    ? "Searching"
    : pending
      ? "Paused"
      : "Ready";
  $("#disk").textContent =
    ((bytes(memory) + bytes(learned)) / 1e6).toFixed(3) + " / 100 MB";
}
function halt() {
  worker?.terminate();
  worker = undefined;
  clearTimeout(timer);
  controls();
}
on("#stop", () => {
  halt();
  message("Search stopped. Resume from the last checkpoint.");
});
on("#resume", () => start());
on("#new", () => {
  pending = undefined;
  halt();
  context = undefined;
  versions.length = 0;
  awaitingName = false;
  proposed = undefined;
  chat.innerHTML = "";
  input.value = "";
  navigate("Agent");
  message(
    "Describe a function, combine operations with “then”, or give me input/output examples.",
  );
  input.focus();
});
function submit(prompt = input.value.trim()) {
  if (!prompt || worker) return;
  pending = undefined;
  controls();
  input.value = "";
  message(esc(prompt), true);
  try {
    if (awaitingName) {
      awaitingName = false;
      if (/^cancel$/i.test(prompt)) {
        message("Rename cancelled.");
        return;
      }
      if (/^[a-zA-Z_$][\w$]*$/.test(prompt)) prompt = "rename it to " + prompt;
    }
    if (proposed) {
      const rule = proposed;
      proposed = undefined;
      if (/^(yes|confirm)[.!]?$/i.test(prompt)) {
        revise(learned, rule);
        void persist();
        message("Mapped " + esc(rule.word) + " to " + esc(rule.op) + ".");
        return;
      }
      if (/^no[.!]?$/i.test(prompt)) {
        message("Mapping discarded.");
        return;
      }
    }
    proposed = propose(prompt);
    if (proposed) {
      message(
        "Use “" +
          esc(proposed.word) +
          "” to " +
          esc(graph[proposed.op].description) +
          "? Reply yes or no.",
      );
      return;
    }
    if (context && current) {
      if (/^explain (?:it|how (?:this|it) works)[.?!]?$/i.test(prompt)) {
        message(inspect(current, true));
        return;
      }
      if (/^undo(?: the last change)?[.!]?$/i.test(prompt)) {
        const prior = versions.pop();
        if (!prior) {
          message("No earlier version in this conversation.");
          return;
        }
        openFile(prior);
        context = prior.plan;
        message("Restored " + esc(prior.name) + ".");
        return;
      }
      if (/^fix (?:the )?failing test[.!]?$/i.test(prompt)) {
        if (
          !failed &&
          !actual.some((v, i) => show(v) !== show(current!.pairs[i][1]))
        ) {
          message("Run the edited program first to collect a failure.");
          return;
        }
        $("#repair").click();
        return;
      }
    }
    const task =
      edit(prompt, context ? current : undefined) ??
      parse(prompt, context, vocabulary(learned));
    pending = {
      prompt,
      job: {
        task,
        memory: memory.map((e) => e.plan),
        mode,
        skip: 0,
        ...(learned.reuse
          ? {
              rules: learned.rules,
              evidence: memory.slice(0, 64).map((e) => e.pairs),
            }
          : {}),
      },
    };
    start();
  } catch (e) {
    const why = (e as Error).message;
    awaitingName = why.startsWith("Ambiguous name");
    message(esc(why));
    record(learned, "command", prompt);
    void persist();
  }
}
on("#send", () => submit());
input.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    submit();
  }
};
function start() {
  if (!pending || worker) return;
  const { prompt, job } = pending,
    offset = job.skip;
  job.mode = mode;
  worker = searchWorker();
  controls();
  const progress = message("Searching typed programs…");
  timer = window.setTimeout(() => {
    halt();
    progress.remove();
    message("Search timed out.");
  }, 30000);
  worker.onerror = () => {
    halt();
    progress.remove();
    message("Worker execution failed.");
  };
  worker.onmessage = async ({
    data: r,
  }: {
    data: (Result & { discovered?: Abstraction }) | number | { error: string };
  }) => {
    if (typeof r === "number") {
      job.skip = r;
      progress.lastChild!.textContent = "Checked " + r + " candidates";
      return;
    }
    progress.remove();
    if ("error" in r) {
      pending = undefined;
      halt();
      message(esc(r.error));
      return;
    }
    runs++;
    attempts += r.tried - offset;
    execs += r.executed;
    if (job.rules === learned.rules && learned.reuse) {
      for (const rule of learned.rules) {
        rule.attempts += r.usage[rule.id] ?? 0;
        if ("solution" in r && r.solution.abstraction?.id === rule.id)
          rule.successes++;
      }
      if (
        r.discovered &&
        changeRules(learned, [...learned.rules, r.discovered])
      )
        message(
          "Learned " +
            esc(r.discovered.id) +
            " · " +
            r.discovered.cost.without +
            " → " +
            r.discovered.cost.with +
            " candidates in a transfer trial. Inspect in Knowledge.",
        );
    }
    record(
      learned,
      job.failure ? "repair" : job.task.plan ? "command" : "examples",
      prompt,
      "solution" in r ? r.solution.plan : undefined,
      "solution" in r ? r.solution.repair : undefined,
    );
    void persist();
    if ("reason" in r) {
      failures++;
      job.skip = r.tried;
      if (r.reason.startsWith("Unsupported")) pending = undefined;
      halt();
      message(r.reason + " after " + r.tried + " candidates.");
      return;
    }
    pending = undefined;
    halt();
    const s = r.solution;
    if (s.reused && !s.abstraction) reuses++;
    if (context && current) {
      versions.push(current);
      if (versions.length > 32) versions.shift();
    }
    context = s.plan;
    memory = remember(memory, s, prompt);
    controls();
    openFile(s, r.elapsed);
    const helpers =
      s.plan.program?.body.filter((step) => step.do === "helper") ?? [];
    const ops = helpers.length
      ? "combine " + helpers.map((h) => h.name).join(", ")
      : s.plan.ops.map((op) => graph[op]?.description ?? op).join(", then ") ||
        "return the input";
    const steps = [
      job.task.plan
        ? "Parsed " + job.task.input + " input"
        : "Read " + s.pairs.length + " examples",
      s.origin,
      ...helpers.map((h) => "Plan " + h.name + " → " + h.id),
      s.abstraction
        ? "Applied learned " +
          s.abstraction.id +
          " with constant " +
          s.abstraction.n
        : s.reused
          ? "Reused a verified plan"
          : helpers.length
            ? "Connected helpers in " + s.name
            : "Composed " + (s.plan.ops.join(" → ") || "identity"),
      "Generated JavaScript",
      "Passed all " + s.pairs.length + " tests",
    ];
    const reply = message(
      "<details open><summary>" +
        icon("chevron-right") +
        "Reasoning <small>" +
        r.elapsed.toFixed(2) +
        " ms</small></summary>" +
        steps
          .map(
            (step) =>
              '<div class="step">' + icon("check") + esc(step) + "</div>",
          )
          .join("") +
        '<small class="tried">' +
        (r.tried - offset) +
        " candidate" +
        (r.tried - offset === 1 ? "" : "s") +
        " checked this run</small></details><p>" +
        (job.task.plan ? "I created" : "One match is") +
        " <code>" +
        s.name +
        "</code> to " +
        esc(ops) +
        "." +
        (job.task.plan ? "" : " Other programs may also fit.") +
        '</p><button class="card"><span class="js">JS</span>' +
        s.name +
        '.js<span class="grow"></span>' +
        icon("arrow-up-right") +
        "</button>" +
        inspect(s),
    );
    reply.querySelector("button")!.onclick = () => {
      openFile(s);
      context = s.plan;
      navigate("Editor");
    };
    if (!other.hidden) navigate(page);
    try {
      await storage(memory);
    } catch {
      message(
        "Storage unavailable. This solution is only available for this session.",
      );
    }
  };
  worker.postMessage(job);
}
icons();
navigate("Agent");
async function boot() {
  try {
    memory = await storage();
    learned = await knowledge();
  } catch {
    message("IndexedDB unavailable. Working in memory.");
  }
  controls();
  if (memory.length && !worker && !chat.children.length) {
    const e = memory[0];
    openFile(e);
    context = e.plan;
    message(esc(e.prompt), true);
    const m = message(
      "Restored the last verified solution from local memory.<button class=card><span class=js>JS</span>" +
        esc(e.name) +
        ".js</button>",
    );
    m.querySelector("button")!.onclick = () => {
      openFile(e);
      context = e.plan;
      navigate("Editor");
    };
  } else if (!chat.children.length && !worker)
    submit("Create a function that sums all positive numbers in an array.");
}
boot();
if (document.documentElement.hasAttribute("data-standalone"))
  $("#local").innerHTML = "<b></b> Offline ready";
else if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => ($("#local").innerHTML = "<b></b> Offline ready"))
    .catch(() => ($("#local").textContent = "Cache unavailable"));
