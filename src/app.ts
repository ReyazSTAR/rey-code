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
import { graph, show, kind, valid, type Plan } from "./ir";
import {
  modes,
  type Mode,
  type Job,
  type Result,
  type Solution,
} from "./search";
import { remember, storage, bytes, type Entry } from "./memory";
import { execute } from "./runner";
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
  "Sum all positive numbers in an array.",
  "Create a function that doubles a number.",
  "Check whether a number is even.",
  "Find the largest number in an array.",
  "Reverse a string.",
  "Sum positive even numbers in an array then double the result.",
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
      "<p>Per search or resume. All modes stop at depth 6, 5,000 stagnant candidates or a 30 second safety timeout. Edited code has a separate 1.8 second timeout.</p><p>Knowledge budget 100 MB · Working memory target 128 MB. Browser heap limits cannot be guaranteed.</p>",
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
        "Knowledge bytes": bytes(memory),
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
}
document
  .querySelectorAll<HTMLElement>("[data-page]")
  .forEach((b) => (b.onclick = () => navigate(b.dataset.page!)));
on("#workspace", () => navigate("Files"));
on("#history", () => navigate("Knowledge"));
on("#file", () => navigate("Files"));
function openFile(s: Solution, time = 0) {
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
    (v, i) => valid(v) && show(v) === show(s.pairs[i]?.[1]),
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
    if (preview && (!valid(x) || kind(x) !== current.plan.input))
      throw Error("Expected " + current.plan.input);
    const r = await execute(
      code(),
      current.name,
      preview ? [x] : current.pairs.map((p) => p[0]),
    );
    if (id !== runnerId) return;
    if (
      !r.actual.every(valid) ||
      r.actual.length !== (preview ? 1 : current.pairs.length)
    )
      throw Error(
        "Expected a finite number, string, boolean, null or numeric array for each result.",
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
  const prompt =
    "Regenerate " +
    current.name +
    ".js from the verified plan and rerun its tests.";
  message(prompt, true);
  pending = {
    prompt,
    job: {
      task: { plan, input: plan.input, pairs },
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
  $("#disk").textContent = (bytes(memory) / 1e6).toFixed(3) + " / 100 MB";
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
    const task = parse(prompt, context);
    pending = {
      prompt,
      job: { task, memory: memory.map((e) => e.plan), mode, skip: 0 },
    };
    start();
  } catch (e) {
    message(esc((e as Error).message));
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
  worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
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
    data: Result | number | { error: string };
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
    if (s.reused) reuses++;
    context = s.plan;
    memory = remember(memory, s, prompt);
    controls();
    openFile(s, r.elapsed);
    const ops =
      s.plan.ops.map((op) => graph[op].description).join(", then ") ||
      "return the input";
    const steps = [
      job.task.plan
        ? "Parsed " + job.task.input + " input"
        : "Read " + s.pairs.length + " examples",
      s.reused
        ? "Reused a verified plan"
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
        "</button>",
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
