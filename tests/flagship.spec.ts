import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function navigate(page: Page, name: string) {
  await expect(page.getByLabel("Toggle sidebar")).toBeVisible();
  if (!(await page.locator("aside").isVisible()))
    await page.getByLabel("Toggle sidebar").click();
  await page
    .locator("nav")
    .getByRole("button", { name: new RegExp("^" + name) })
    .click();
}
async function viewport(page: Page) {
  expect(
    await page.locator("main").evaluate((m) => m.scrollWidth <= m.clientWidth),
  ).toBeTruthy();
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (err) => {
    throw err;
  });
  if (process.env.TEST_STATIC === "1")
    page.on("request", (req) => {
      expect(req.method()).toBe("GET");
      expect(new URL(req.url()).hostname).toBe("127.0.0.1");
      expect(new URL(req.url()).pathname).not.toMatch(/^\/api\//);
    });
  await page.goto("/");
  await expect(page.locator(".battles button")).toHaveCount(6);
});
test("first win, pending action audit, journal and saved board", async ({
  page,
}) => {
  await page.getByText("Health & Energy").click();
  await expect(page.locator(".starter .portrait")).toHaveCount(3);
  await page.getByText("Get my first challenge").click();
  await page.getByText("Accept Challenge").click();
  await expect(page.locator(".streak")).toContainText("1 day");
  await expect(page.locator(".featured .card")).toHaveCount(3);
  await page.reload();
  await page.getByText("Accountability Check-In").click();
  await page.getByLabel("What got in the way?").fill("I ran out of time");
  await page
    .getByLabel("What will you change")
    .fill("Schedule ten minutes tonight");
  await page.getByText("Log takeaway in Journal").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await navigate(page, "Journal");
  await expect(page.locator(".paper")).toContainText(
    "Schedule ten minutes tonight",
  );
  await viewport(page);
});
test("command search, source drawer, cross examination and replay", async ({
  page,
}) => {
  await page.getByText("Skip for now").click();
  await page.getByText("View all mentors").waitFor();
  await page.keyboard.press("Control+k");
  await page.locator(".palette input").fill("Revising a conviction");
  await page.locator(".palette input").press("Enter");
  await expect(page.locator(".direct-context")).toContainText(
    "Revising a conviction",
  );
  await page.getByText("Roundtable", { exact: true }).click();
  await page
    .getByLabel("Ask the Council")
    .fill("@Jensen Should we build a GPU cluster for a school?");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".chamber .reply")).toHaveCount(3);
  await expect(page.locator(".matrix")).toContainText("Agreement");
  const panel = await page.locator(".chamber .person b").allInnerTexts();
  await page.getByText("Cross-Examine").nth(1).click();
  await page
    .getByLabel("Ask the Council")
    .fill("Why would this work on a tiny budget?");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".seats2 .person b")).toHaveText([
    panel[0],
    panel[2],
  ]);
  await page.locator(".seats2 .basis summary").first().click();
  await expect(page.locator(".inspector blockquote")).toBeVisible();
  await page.getByText("Pin to Direct Chat").click();
  await expect(page.locator(".direct-context")).toContainText(panel[0]);
  await viewport(page);
});
test("all five worksheets, saved canvas critique and constellation", async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.getByText("Skip for now").click();
  await navigate(page, "Academy");
  await page.getByText("Frameworks Lab", { exact: true }).click();
  for (let i = 0; i < 5; i++) {
    await page.locator(".tool-picker button").nth(i).click();
    await page
      .getByPlaceholder("Give this canvas a name")
      .fill("Decision " + i);
    if (i === 0) {
      await page.locator("input[type=range]").first().fill("10");
      await expect(page.locator(".result")).toContainText("5.00");
    }
    if (i === 1) await expect(page.locator(".result")).toContainText("90.00");
    for (const box of await page.locator(".worksheet textarea").all())
      await box.fill("Research customer needs");
    if (i === 3) {
      await page.getByLabel("Stressor").fill("A delay");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await page.getByText("A delay").click();
      await expect(page.locator(".sorter>div").last()).toContainText("A delay");
    }
    await page.getByText("Save canvas", { exact: true }).click();
    await expect(page.locator(".lab .list")).toHaveCount(i + 1);
    await viewport(page);
  }
  await page.reload();
  await navigate(page, "Academy");
  await page.getByText("Constellation", { exact: true }).click();
  await expect(page.locator(".map g")).toHaveCount(24);
  await page.getByLabel("Explore mentor").selectOption("nassim-taleb");
  await expect(page.locator(".constellation h2")).toContainText("Taleb");
  await expect(page.locator(".connection").first()).toBeVisible();
  await viewport(page);
  await page.getByText("Frameworks Lab", { exact: true }).click();
  await expect(page.locator(".lab .list")).toHaveCount(5);
  await page.getByText("Critique", { exact: true }).first().click();
  await expect(page.locator(".reply b")).toContainText("Elon Musk");
  await navigate(page, "Academy");
  await page.getByText("Critique", { exact: true }).nth(1).click();
  await expect(page.locator(".question")).toContainText(
    "Outside control — A delay",
  );
  await expect(page.locator(".reply b")).toContainText("Marcus Aurelius");
  await expect(page.locator(".direct-context")).toContainText(
    "Limits of control",
  );
});
test("daily shortcuts, timer, real PNGs, progress and Playbook", async ({
  page,
}) => {
  await page.getByText("Skip for now").click();
  await navigate(page, "Daily 1%");
  await page.getByText("Full 30 Sprint").click();
  await expect(page.locator(".stack")).toContainText("1 / 30");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".stack")).toContainText("2 / 30");
  await page.keyboard.press("Space");
  await expect(page.locator(".stack .step")).toBeVisible();
  await page.keyboard.press("s");
  await expect(
    page.getByText("Saved to Playbook", { exact: true }).first(),
  ).toBeVisible();
  await page.locator(".clock button").first().click();
  await expect(page.locator(".clock")).toContainText("Pause");
  await page.getByRole("button", { name: "Share Card" }).click();
  for (const [label, height] of [
    ["9:16 Story", 1920],
    ["1:1 Square", 1080],
  ] as const) {
    await page.getByText(label).click();
    await expect(page.locator(".share canvas")).toHaveAttribute(
      "height",
      String(height),
    );
    const download = page.waitForEvent("download");
    await page.getByText("Download PNG").click();
    const bytes = await readFile(await (await download).path());
    expect(bytes.readUInt32BE(16)).toBe(1080);
    expect(bytes.readUInt32BE(20)).toBe(height);
    expect(bytes.length).toBeGreaterThan(20000);
  }
  await page.getByLabel("Close share").click();
  await page.keyboard.press("c");
  await expect(page.locator(".streak")).toContainText("1 day streak");
  await page.getByText("Your progress").click();
  await expect(page.locator(".heat i")).toHaveCount(365);
  await expect(page.locator(".radar text")).toHaveCount(6);
  await expect(page.locator(".progress-view .list")).toHaveCount(1);
  await viewport(page);
});
test("briefing selects the offline voice, changes speed and stops on navigation", async ({
  page,
}) => {
  await page.evaluate(() => {
    const calls: string[] = [];
    const record = (s: string) => {
      calls.push(s);
      document.body.dataset.audio = calls.join(" ");
    };
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class {},
    });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        getVoices: () => [
          { lang: "en-US", localService: false },
          { lang: "en-GB", localService: true },
        ],
        speak: (u: SpeechSynthesisUtterance) =>
          record(u.voice!.lang + "@" + u.rate),
        resume: () => record("resume"),
        pause: () => record("pause"),
        cancel: () => record("cancel"),
      },
    });
  });
  await page.getByText("Skip for now").click();
  await navigate(page, "Daily 1%");
  await page.getByText("Listen to Briefing").click();
  await page.locator(".listen button").click();
  await expect(page.locator(".listen button")).toHaveText("Resume");
  await page.locator(".listen button").click();
  for (const rate of ["1.25", "1.5"])
    await page.getByLabel("Briefing speed").selectOption(rate);
  await page.getByText("Your progress").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-audio",
    /en-GB@1 pause resume .*en-GB@1.25 .*en-GB@1.5 cancel$/,
  );
  await page.getByRole("button", { name: "Share Card" }).click();
  await expect(page.locator(".share canvas")).toHaveAttribute("height", "1920");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy Image" }).click();
  await expect(page.locator(".share small")).toHaveText("Image copied");
  expect(
    await page.evaluate(
      async () => (await navigator.clipboard.read())[0].types,
    ),
  ).toContain("image/png");
});

test("daily duel, calendar, results, source ownership and next-day review", async ({
  page,
}) => {
  test.setTimeout(55000);
  await page.clock.setFixedTime(new Date("2027-12-31T11:00:00"));
  await page.reload();
  await page.getByText("Focus & Procrastination").click();
  await page.getByText("Get my first challenge").click();
  await page.getByText("Accept Challenge").click();
  const banner = page.getByRole("button", { name: "Daily Duel", exact: true });
  await expect(banner).toContainText("zero motivation");
  await banner.click();
  await page.locator(".duel-paths button").first().click();
  await expect(page.locator(".duel-result")).toContainText("+10 XP");
  await expect(page.locator(".duel-reveal")).toContainText("James Clear");
  await page.getByText(/See Cal Newport/).click();
  await expect(page.locator(".duel-reveal")).toContainText("Cal Newport");
  await page.locator(".duel .basis summary").click();
  await expect(page.locator(".inspector blockquote")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("Back to my pick").click();
  await page.locator(".duel-remind summary").click();
  await page.getByLabel("Reminder time").fill("14:05");
  const download = page.waitForEvent("download");
  await page.getByText("Download .ics").click();
  const ics = await readFile(await (await download).path(), "utf8");
  expect(ics).toContain("DTSTART:20280101T140500");
  expect(ics).not.toMatch(/RRULE|James Clear|motivation|Procrastination/);
  await page.reload();
  await banner.click();
  await expect(page.locator(".duel-reveal")).toContainText("James Clear");
  await page.getByText(/duel played/).click();
  await expect(page.locator(".seal-grid button")).toHaveCount(24);
  await expect(page.locator(".seal-grid .collected")).toHaveCount(1);
  await expect(page.locator(".stats")).toContainText("10 XP");
  await page.clock.setFixedTime(new Date("2028-01-01T09:00:00"));
  await page.reload();
  await banner.click();
  await expect(page.locator(".review-move")).toContainText("Make it tiny");
  await page.getByText("Mixed", { exact: true }).click();
  await expect(page.locator(".duel-feedback")).toContainText(
    "Reserve the hour",
  );
  await page.getByText("Play today’s duel").click();
  await page.locator(".duel-paths button").last().click();
  await page.getByText(/duels played/).click();
  await expect(page.locator(".stats")).toContainText("20 XP");
  await expect(page.locator(".duel-history")).toContainText("Mixed");
  await expect(page.locator(".seal-grid .collected")).toHaveCount(2);
  await viewport(page);
  await page.clock.setFixedTime(new Date("2028-01-06T09:00:00"));
  await page.reload();
  await banner.click();
  await page.getByText("Skip to today’s duel").click();
  await expect(page.locator(".duel-paths button")).toHaveCount(2);
});
