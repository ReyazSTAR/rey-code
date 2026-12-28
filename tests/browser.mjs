import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
const page = await browser.newPage({ viewport: { width: 1320, height: 840 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e));
page.setDefaultTimeout(6000);
const wait = (text) => page.getByText(text, { exact: false }).last().waitFor();
async function send(text) {
  await page.fill("textarea", text);
  await page.click("#send");
}
async function edit(text) {
  await page.click(".cm-content");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(text);
  await page.click("#run");
}
try {
  if (process.env.STANDALONE) {
    await page.context().setOffline(true);
    await page.route("https://rey.test/", (route) =>
      route.fulfill({ path: "Rey-Code.html", contentType: "text/html" }),
    );
    await page.goto("https://rey.test/");
  } else await page.goto("http://localhost:3000");
  await wait("Offline ready");
  await page.waitForSelector(".card");
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator("td.green").count(), 6);
  await page.click("[data-tab=Preview]");
  await page.fill(".try input", "[-2,9,5]");
  await page.click("#try");
  await wait("→ 14");
  await edit("function sumPositive(){return 0}");
  await page.waitForSelector("td.red");
  await page.click("#repair");
  await page.locator("td.green").nth(5).waitFor();
  assert.equal(await page.locator("td.green").count(), 6);
  await edit("function sumPositive(){while(true){}}");
  await wait("timed out");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().setOffline(true);
  await page.reload();
  await wait("Restored the last verified");
  await send("Sum all positive numbers in an array.");
  await wait("Reused a verified plan");
  await send("2 → 5; 3 → 7; -1 → -1");
  await wait("One match is");
  await page.locator(".card").last().click();
  await page.waitForSelector("td.green");
  assert.equal(await page.locator("td.green").count(), 3);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.click("#mobile [data-page=Agent]");
  await page.click("#mode");
  await page.click("[data-mode=Eco]");
  await send("1 -> 999; 2 -> 888");
  await wait("Budget reached after 100");
  await page.click("#resume");
  await wait("Budget reached after 200");
  await page.evaluate(() => {
    document.querySelector("#resume").click();
    document.querySelector("#stop").click();
  });
  await wait("Search stopped");
  await page.click("#resume");
  await wait("Budget reached after 300");
  assert.deepEqual(errors, []);
  console.log(
    "Desktop, mobile, repair, timeout, offline memory, synthesis and checkpoints passed.",
  );
} finally {
  await browser.close();
}
