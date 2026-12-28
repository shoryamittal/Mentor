import { chromium, expect } from "@playwright/test";
import { duels } from "../src/duels.ts";
import { existsSync } from "node:fs";
const b = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const page = await b.newPage({
    viewport: { width: 320, height: 700 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  const posts = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() !== "GET") posts.push(r.url());
  });
  await page.clock.install({ time: new Date("2027-09-01T10:00:00") });
  await page.goto("http://127.0.0.1:" + Number(process.env.PORT || 10000));
  await page.getByText("Skip for now").click();
  await page.locator(".duel-banner").waitFor();
  const check = async () =>
    expect(
      await page
        .locator("dialog[open]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
  for (const [idx, duel] of duels.entries()) {
    await page.locator(".duel-banner").click();
    if (idx) await page.locator(".review-move>.text").click();
    await expect(page.locator(".duel > h2")).toHaveText(duel.question);
    await check();
    await page
      .locator(".duel-paths button")
      .nth(idx % 2)
      .click();
    for (const i of [idx % 2, 1 - (idx % 2)]) {
      await expect(page.locator(".duel-reveal>h2")).toHaveText(
        duel.paths[i][1],
      );
      await check();
      if (i === idx % 2)
        await page.locator(".duel-result>.text").first().click();
    }
    await page.keyboard.press("Escape");
    await page.clock.fastForward(86400000);
  }
  console.log("Checked both choices in all 24 duels at 320px.");
  expect(posts).toEqual([]);
  expect(errors).toEqual([]);
} finally {
  await b.close();
}
