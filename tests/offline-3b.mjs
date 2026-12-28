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
  for (const n of [4, 5, 6]) await send("multiply each number by " + n);
  await p.getByText("Learned family-", { exact: false }).waitFor();
  await p.reload();
  await p.waitForSelector(".card");
  await send("[[[2,3],[34,51]],[[0,-1],[0,-17]]]");
  await p
    .getByText("Applied learned family-", { exact: false })
    .waitFor({ state: "attached" });
  await p.click("[title=Knowledge]");
  const summary = p.locator("summary").filter({ hasText: "trial candidates" });
  await summary.click();
  assert.match(
    await p.locator("[data-delete-rule]").locator("..").innerText(),
    /"successes": 1/,
  );
  await p.click("[data-delete-rule]");
  assert.equal(await summary.count(), 0);
  await p.reload();
  await p.waitForSelector(".card");
  await p.click("[title=Knowledge]");
  await p.click("#undoRule");
  await summary.waitFor();
  await p.click("#reuse");
  await p.reload();
  await p.waitForSelector(".card");
  await send("[[[2,3],[38,57]],[[0,-1],[0,-19]]]");
  assert.equal(
    await p.getByText("Applied learned family-", { exact: false }).count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Offline learning, reload, reuse, deletion, rollback and opt-out passed.",
  );
} finally {
  await browser.close();
}
