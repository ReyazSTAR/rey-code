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
  async function submit(prompt) {
    const index = await page.locator(".card").count();
    await page.fill("textarea", prompt);
    await page.click("#send");
    await page.locator(".card").nth(index).waitFor();
  }
  async function preview(input, expected) {
    await page.click("[data-tab=Preview]");
    await page.fill(".try input", JSON.stringify(input));
    await page.click("#try");
    await page
      .getByText("→ " + JSON.stringify(expected), { exact: true })
      .waitFor();
  }
  await submit("Factorial");
  await page.getByText("Built-in operation", { exact: true }).waitFor();
  await preview(9, 362880);
  await submit("flatten a nested array");
  await preview([1, [2, [], [3]]], [1, 2, 3]);
  await submit("group numbers by sign");
  await preview([-4, 2, 0], { negative: [-4], zero: [0], positive: [2] });
  await submit("average squared distinct positives");
  await preview([-1, 2, 3, 3], 6.5);
  await submit("0 -> 3; 1 -> 4; 2 -> 11; 3 -> 26; 4 -> 63; 5 -> 152");
  await page.getByText("Synthesized from examples", { exact: true }).waitFor();
  await preview(6, 367);
  await page.reload();
  await page
    .getByText("Restored the last verified", { exact: false })
    .waitFor();
  await preview(6, 367);
  await page.evaluate(() => {
    document.querySelector("textarea").value = "[[[1,3,5],99], [[-1,8],98]]";
    document.querySelector("#send").click();
    document.querySelector("#stop").click();
  });
  await page.getByText("Search stopped", { exact: false }).waitFor();
  await submit("GCD of two numbers");
  await preview([84, 30], 6);
  assert.deepEqual(errors, []);
  console.log(
    "Offline algorithms, synthesis, preview, reload and cancellation passed.",
  );
} finally {
  await browser.close();
}
