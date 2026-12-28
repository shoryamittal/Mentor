import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launchPersistentContext("", {
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  page.on("console", (msg) => {
    if (["warning", "error"].includes(msg.type()))
      console.log(msg.type(), msg.text().split("?")[0].slice(0, 250));
  });
  page.on("requestfailed", (r) =>
    console.log(r.failure()?.errorText, new URL(r.url()).hostname),
  );
  page.on("request", (req) => assert.equal(req.method(), "GET"));
  await page.goto(process.env.APP_URL || "http://127.0.0.1:10000");
  const run = page.getByRole("button", { name: "Download AI" });
  await run.waitFor();
  const device = page.locator(".device");
  const interval = setInterval(async () => {
    if (!page.isClosed())
      console.log(
        (await device.textContent({ timeout: 1000 }).catch(() => null))?.slice(
          0,
          125,
        ),
      );
  }, 10000);
  try {
    if (process.env.MODEL_FILE) {
      await page.route("https://huggingface.co/**", (route) => route.abort());
      await run.click();
      await page
        .getByLabel("Open model file")
        .setInputFiles({
          name: "broken.gguf",
          mimeType: "application/octet-stream",
          buffer: Buffer.from("invalid"),
        });
      await page.getByText(/Model check failed/).waitFor();
      await page
        .getByLabel("Open model file")
        .setInputFiles(process.env.MODEL_FILE);
      await page.locator(".device [role=alert]").waitFor({ state: "hidden" });
    } else await run.click();
    await page
      .locator(".device.ready, .device [role=alert]")
      .first()
      .waitFor({ timeout: 1800000 });
    console.log(await device.innerText());
    assert.ok(await page.locator(".device.ready").count());
  } finally {
    clearInterval(interval);
  }
  await page
    .getByLabel("Ask the Council")
    .fill(
      "@Bill How can a rural school teach coding without reliable internet?",
    );
  await page.getByLabel("Send question").click();
  await page
    .getByText(/AI interpretation|No generated answer/)
    .first()
    .waitFor({ timeout: 360000 });
  console.log((await page.locator("article").last().innerText()).slice(-720));
  assert.equal(await page.getByText("AI interpretation").count(), 1);
  console.log(
    await page.evaluate(async () => await navigator.storage.estimate()),
  );
  await page.reload();
  await page.getByLabel("Ask the Council").waitFor();

  await page
    .getByRole("button", { name: "Start AI" })
    .waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Start AI" }).click();
  await page.locator(".device.ready").waitFor({ timeout: 160000 });
  await page
    .getByLabel("Ask the Council")
    .fill("@Jensen How can I reduce the costs of a GPU cluster?");
  await page.getByLabel("Send question").click();
  await page.getByLabel("Stop generating").click();
  await page.getByLabel("Send question").waitFor();
  await page.getByLabel("Workspace settings").click();
  await page.getByText("Remove downloaded AI").click();
  await page.getByText(/Model removed/).waitFor();
  assert.equal(
    await page.evaluate(async () => {
      const names = [];
      for await (const name of (await navigator.storage.getDirectory()).keys())
        names.push(name);
      return names.some((n) => n.endsWith(".gguf"));
    }),
    false,
  );
  console.log(
    "Generation, reload from saved weights, cancellation and model removal passed.",
  );
} finally {
  await browser.close();
}
