import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.context().setOffline(true);
  await page.route("https://rey.test/", (route) =>
    route.fulfill({ path: "Rey-Code.html", contentType: "text/html" }),
  );
  await page.goto("https://rey.test/");
  await page.waitForSelector(".card");
  await page.fill(
    "textarea",
    "Build a function named checkout with parameters qty and price calculate subtotal as qty times price then calculate discount as subtotal times 0.1 then return subtotal minus discount.",
  );
  await page.click("#send");
  await page.getByText("Connected helpers in checkout").waitFor();
  assert.match(
    await page.locator(".cm-content").innerText(),
    /calcDiscount\(subtotal\)/,
  );
  async function preview() {
    await page.click("[data-tab=Preview]");
    await page.fill(".try input", "[3,20]");
    await page.click("#try");
    await page.getByText("→ 54", { exact: true }).waitFor();
  }
  await preview();
  await page.reload();
  await page
    .getByText("Restored the last verified", { exact: false })
    .waitFor();
  await preview();
  assert.deepEqual(errors, []);
  console.log(
    "Offline standalone generation, preview and restored checkout passed",
  );
} finally {
  await browser.close();
}
