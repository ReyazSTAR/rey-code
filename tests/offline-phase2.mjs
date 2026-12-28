import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  p.setDefaultTimeout(5000);
  await p.route("https://rey.test/", (r) =>
    r.fulfill({ path: "Rey-Code.html", contentType: "text/html" }),
  );
  await p.goto("https://rey.test/");
  await p.waitForSelector(".card");
  async function send(prompt, match) {
    const n = await p.locator(".card").count();
    await p.fill("textarea", prompt);
    await p.click("#send");
    if (match) await p.getByText(match, { exact: false }).last().waitFor();
    else await p.locator(".card").nth(n).waitFor();
  }
  await send(
    'When I say "shout", I mean convert text to uppercase.',
    "Reply yes",
  );
  await send("yes", "Mapped shout");
  await p.reload();
  await p.getByText("Restored the last", { exact: false }).waitFor();
  await send("shout text");
  await send("add two numbers");
  await send("Change the function name.", "What should I call it");
  await send("comet");
  await send("add another parameter");
  await p.click("#run");
  await p.waitForSelector("td.green");
  assert.equal(await p.locator("td.green").count(), 6);
  await send("Undo the last change", "Restored comet");
  assert.match(await p.locator(".cm-content").innerText(), /comet\(a, b\)/);
  await send('Print "a < b & c"');
  await send("Now make it return the result instead of printing it.");
  assert.match(
    await p.locator(".cm-content").innerText(),
    /return "a < b & c"/,
  );
  await send("Explain how this works", "Execution");
  await p.click("[title=Knowledge]");
  await p.waitForSelector("#rollback");
  const download = p.waitForEvent("download");
  await p.click("#export");
  const path = await (await download).path();
  await p.click("#rollback");
  assert.equal(await p.locator("[data-forget]").count(), 0);
  const dialogs = [];
  p.on("dialog", async (d) => {
    dialogs.push(d.message());
    await d.accept();
  });
  const restored = p.waitForEvent("dialog", (d) => d.type() === "alert");
  await p.setInputFiles("#import", path);
  await p.waitForSelector("[data-forget]");
  await restored;
  assert.match(dialogs.at(-1), /Reverified [1-9]/);
  assert.deepEqual(errors, []);
  console.log(
    "Offline standalone, vocabulary persistence and rollback, edits, multi-argument execution, undo and reimport passed",
  );
} finally {
  await browser.close();
}
