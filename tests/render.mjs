import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const site = process.env.APP_URL || "http://127.0.0.1:10000";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors = [],
      requests = [],
      posts = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      requests.push(r.url());
      if (r.method() === "POST") posts.push(r.postDataJSON());
    });
    const res = await page.request.get(site + "/healthz", { timeout: 120000 });
    assert.equal((await res.json()).inference, "server");
    await page.goto(site, { timeout: 120000 });
    await page.getByText("Skip for now").click();
    const box = page.getByLabel("Ask the Council");
    await box.waitFor({ timeout: 90000 });
    assert.equal(
      await page.getByText(/Download AI|Start Qwen3|Set up AI/).count(),
      0,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const key = "mentor-council.workspace.v1";
    await page.locator(".duel-banner").click();
    await page
      .locator(".duel-paths button")
      .nth(width === 390 ? 0 : 1)
      .click();
    await page.locator(".duel-result").waitFor();
    const move = await page.locator(".duel-reveal > h2").innerText();
    await page.reload();
    await page.locator(".duel-banner").click();
    assert.equal(await page.locator(".duel-reveal > h2").innerText(), move);
    assert.equal(posts.length, 0);
    console.log(width, "Daily Duel saved locally", move);
    await page.evaluate(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            name: "Old workspace",
            welcome: -1,
            memory: true,
            chats: [],
            actions: [],
            entries: [
              {
                id: crypto.randomUUID(),
                text: "rural school gpu cluster coding PRIVATE NOTE",
              },
            ],
            lessons: [],
            days: [],
          }),
        ),
      key,
    );
    await page.reload();
    const q =
      width === 390
        ? "@Bill How can a rural school teach coding without reliable internet?"
        : "@Jensen How can we reduce downtime in a cloud cluster?";
    await box.fill(q);
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/api/application"),
      { timeout: 120000 },
    );
    await page.getByLabel("Send question").click();
    const answer = await response;
    assert.equal(answer.status(), 200);
    const { body, sourceId } = await answer.json();
    assert.ok(
      sourceId.startsWith(width === 390 ? "bill-gates/" : "jensen-huang/"),
    );
    await page.getByText("AI interpretation", { exact: true }).waitFor();
    assert.ok(
      (await page.locator("article").last().innerText()).includes(body),
    );
    assert.equal(posts.length, 1);
    assert.equal(posts[0].journal, undefined);
    assert.doesNotMatch(JSON.stringify(posts), /PRIVATE NOTE/);
    assert.ok(
      requests.every(
        (url) =>
          url.startsWith(site + "/") &&
          !/\.gguf|\.wasm|wllama|huggingface/i.test(url),
      ),
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(width, sourceId, body);
    await page.close();
  }
} finally {
  await browser.close();
}
