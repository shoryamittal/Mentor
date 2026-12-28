import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
const posts = [];
page.on("request", (r) => {
  if (r.method() === "POST") posts.push(r.postDataJSON());
});
try {
  await page.goto("http://127.0.0.1:" + Number(process.env.PORT || 10000));
  await page.getByText("Skip for now").click();
  const box = page.getByLabel("Ask the Council");
  await box.fill("@Rockefeller How do I track spending and expenses?");
  await page.getByLabel("Send question").click();
  await page.getByLabel("Stop generating").click();
  await box.fill("@Rockefeller How do I track spending and expenses?");
  await page.getByLabel("Send question").click();
  await page.getByText("AI interpretation", { exact: true }).waitFor();
  assert.match(
    await page.locator("article").last().innerText(),
    /Random Reminiscences/,
  );
  await page.getByText("Roundtable", { exact: true }).click();
  await box.fill(
    "@Jensen How can a school reduce the cost of a GPU cluster without risking downtime?",
  );
  await page.getByLabel("Send question").click();
  await page.locator(".verdict").waitFor({ timeout: 120000 });
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("mentor-council.workspace.v1")),
  );
  const panel = saved.chats[0].turns.at(-1).replies;
  assert.equal(new Set(panel.map((r) => r.slug)).size, 3);
  assert.equal(panel[0].slug, "jensen-huang");
  assert.ok(panel.every((r) => r.sourceId.startsWith(r.slug + "/")));
  assert.ok(panel.some((r) => r.generated));
  const beforeCross = posts.length;
  await page.getByText("Cross-Examine").first().click();
  await page.getByLabel("Send question").click();
  await page.locator(".seats2").waitFor({ timeout: 120000 });
  const challenges = posts.slice(beforeCross);
  assert.deepEqual(
    [...new Set(challenges.map((c) => c.sourceId))],
    panel.slice(1).map((c) => c.sourceId),
  );
  assert.ok(
    challenges.every((c) => c.proposal.includes(panel[0].step.slice(0, 100))),
  );
  await page.locator("nav").getByText("Academy").click();
  await page.getByText("Inversion", { exact: true }).click();
  await page
    .getByPlaceholder("Apply to a learning goal…")
    .fill("Avoid launching a product with no customers");
  await page.getByRole("button", { name: "Adapt", exact: true }).click();
  await page.getByText("Lesson personalized").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "38 Letters", exact: true }).click();
  await page.getByText("Read alongside your own copy").click();
  const count = posts.length;
  await page.getByLabel("Open your letters file").setInputFiles({
    name: "private.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Letter I\nPrivate content\nLetter XXXVIII\nPRIVATE_SEARCH_38",
    ),
  });
  await page.getByText("Search the 38 letters and study notes").click();
  await page.getByLabel("Search this reader").fill("PRIVATE_SEARCH_38");
  await page.locator(".reader-results button").click();
  assert.equal(await page.locator(".copy p").innerText(), "PRIVATE_SEARCH_38");
  assert.equal(posts.length, count);
  assert.ok(
    !JSON.stringify(await page.evaluate(() => ({ ...localStorage }))).includes(
      "PRIVATE_SEARCH_38",
    ),
  );
  assert.ok(!JSON.stringify(posts).includes("PRIVATE_SEARCH_38"));
  console.log(
    "Cancellation, Rockefeller citation, roundtable, adapted lesson and private letter search passed.",
    panel.map((r) => [r.slug, r.generated]),
  );
} finally {
  await browser.close();
}
