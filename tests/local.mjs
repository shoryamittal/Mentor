import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createApp } from "../server/index.ts";
import { local } from "../server/engine.ts";
assert.ok(
  local,
  "Run npm run setup:local and unset OPENAI_API_KEY before this check",
);
const { app, store } = await createApp(":memory:");
const server = app.listen(0, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.getByText("Skip for now").click();
  await page
    .getByLabel("Ask the Council")
    .fill(
      "@Bill How can a rural school teach coding without reliable internet?",
    );
  await page.getByLabel("Send question").click();
  await page
    .getByRole("heading", { name: "Bill Gates" })
    .waitFor({ timeout: 90000 });
  await page.getByText("AI interpretation").waitFor({ timeout: 90000 });
  assert.ok((await page.locator(".reply p").first().innerText()).length > 8);
  await page.getByText("Roundtable").click();
  await page
    .getByLabel("Ask the Council")
    .fill("@Jensen How can I reduce the costs of a GPU cluster?");
  await page.getByLabel("Send question").click();
  await page
    .getByRole("heading", { name: "Jensen Huang" })
    .waitFor({ timeout: 90000 });
  await page.locator(".verdict").waitFor({ timeout: 100000 });
  assert.equal(await page.getByText("AI interpretation").count(), 2);
  assert.equal(
    await page.locator("article").last().locator(".reply").count(),
    3,
  );
  await page.getByLabel("Ask the Council").fill("What about scheduling?");
  await page.getByLabel("Send question").click();
  await page.getByLabel("Stop generating").click();
  await page.getByLabel("Send question").waitFor();
  const res = await page.request.post(
    "http://127.0.0.1:" + server.address().port + "/api/lesson",
    {
      data: { slug: "elon-musk", goal: "Reduce the cost of a battery pack" },
      timeout: 105000,
    },
  );
  assert.equal((await res.json()).live, true);
  assert.equal(
    store.db.prepare("SELECT count(*) as count FROM workspaces").get().count,
    1,
  );
  console.log(
    "Local AI generated a direct answer, a streamed roundtable and a personalized lesson. Cancellation passed.",
  );
} finally {
  await browser.close();
  server.close();
  store.db.close();
}
