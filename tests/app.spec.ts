import { expect, test, type Page } from "@playwright/test";

async function navigate(page: Page, name: string) {
  if (!(await page.locator("aside").isVisible()))
    await page.getByLabel("Toggle sidebar").click();
  await page
    .locator("nav")
    .getByRole("button", { name: new RegExp("^" + name) })
    .click();
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Ask the Council" }),
  ).toBeVisible();
});
test("journal recall, routing, saved action, history and deletion", async ({
  page,
}) => {
  await navigate(page, "Journal");
  await page.getByText("New entry").click();
  await page
    .locator("dialog textarea")
    .fill("I struggled with a writing habit.");
  await page.getByText("Save entry").click();
  await expect(page.locator(".paper")).toContainText("writing habit");
  await navigate(page, "Council chat");
  await page.getByText("Build better habits").click();
  await page.getByLabel("Send question").click();
  await expect(page.locator(".reply")).toContainText("James Clear");
  await expect(page.locator(".reply")).toContainText("writing habit");
  await page.getByText("Save action").click();
  await page.getByText("View in action list").click();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("checkbox").check();
  await expect(page.getByRole("checkbox")).toBeEnabled();
  await expect(page.locator("main")).toContainText("1 completed");
  await page.reload();
  await navigate(page, "History");
  await page.locator(".history").click();
  await expect(page.locator(".reply")).toContainText("James Clear");
  await navigate(page, "Action list");
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByLabel("Delete action").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});
test("founder profiles, mentor lock and tagged roundtable", async ({
  page,
}) => {
  await page.getByText("View all 23").click();
  await expect(page.locator(".card")).toHaveCount(23);
  await page.getByText("Bill Gates").click();
  await page.getByText("Chat directly").click();
  await page.getByLabel("Ask the Council").fill("How can we expand access?");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".reply b")).toHaveText("Bill Gates");
  await page.getByText("Roundtable").click();
  await page.getByLabel("Ask the Council").fill("@Jensen");
  await page.locator(".tags").getByText("Jensen Huang").click();
  await page
    .getByLabel("Ask the Council")
    .pressSequentially("Is AI worth the cost?");
  await page.getByLabel("Send question").click();
  await expect(page.locator(".verdict")).toBeVisible();
  await expect(page.locator("article").last().locator(".reply")).toHaveCount(3);
  await expect(page.locator("article").last().locator("b").first()).toHaveText(
    "Jensen Huang",
  );
  await page.getByText("Direct", { exact: true }).click();
  await page.locator("dialog input").fill("Elon");
  await page.locator("dialog").getByText("Elon Musk").click();
  await page.getByLabel("Ask the Council").fill("What about hardware?");
  await page.getByLabel("Ask the Council").press("Enter");
  await expect(page.locator(".reply b").last()).toHaveText("Elon Musk");
});
test("learning, reflection and daily practice persist", async ({ page }) => {
  await navigate(page, "Academy");
  await page.getByText("Inversion", { exact: true }).click();
  await page.getByText("Complete lesson").click();
  await expect(page.getByText("Lesson completed")).toBeDisabled();
  await page.getByText("Reflect in journal").click();
  await page.getByText("Save entry").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await navigate(page, "Daily 1%");
  await page.getByText("Complete today’s practice").click();
  await expect(page.locator(".streak")).toContainText("1 day streak");
  await page.reload();
  await expect(page.locator(".streak")).toContainText("1 day streak");
  await navigate(page, "Academy");
  await expect(page.locator("progress")).toHaveAttribute("value", "1");
  await navigate(page, "Journal");
  await expect(page.locator(".paper")).toHaveCount(1);
});
test("theme, profile, memory switch and responsive layout", async ({
  page,
}) => {
  await page.getByLabel("Dark mode").click();
  if (!(await page.locator("aside").isVisible()))
    await page.getByLabel("Toggle sidebar").click();
  await page.getByLabel("Workspace settings").click();
  await page.locator("dialog input[type=checkbox]").uncheck();
  await page.getByLabel("Workspace name").fill("My Council");
  await page.getByText("Save settings").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Light mode")).toBeVisible();
  await navigate(page, "Journal");
  await expect(page.getByText(/Chat recall is off/)).toBeVisible();
  await navigate(page, "Council chat");
  for (const width of [320, 375, 768, 850, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
});

test("an unsuccessful action update restores the previous value", async ({
  page,
}) => {
  await navigate(page, "Action list");
  await page.getByPlaceholder("Add a next step").fill("Write a paragraph");
  await page.getByText("Add", { exact: true }).click();
  const task = page.getByRole("checkbox");
  await expect(task).toBeEnabled();
  await page.route("**/api/change", (route) =>
    route.fulfill({ status: 409, json: { error: "Please refresh" } }),
  );
  await task.click();
  await expect(page.getByRole("status")).toContainText("Please refresh");
  await expect(task).not.toBeChecked();
});

test("search the index, study a pinned reading and compare answers", async ({
  page,
}) => {
  await navigate(page, "Academy");
  await page.getByRole("button", { name: "Sources", exact: true }).click();
  await page.getByLabel("Filter by mentor").selectOption("jensen-huang");
  await page.getByText("Further reading", { exact: true }).click();
  await page.getByLabel("Search ideas and works").fill("cake");
  await expect(page.locator(".further a").first()).toContainText(
    "AI Is a 5-Layer Cake",
  );
  await page.getByLabel("Search ideas and works").fill("");
  await page.getByText("Checked passages").click();
  await expect(page.locator(".reading-list details")).toHaveCount(4);
  await page.getByText("Physical constraints on AI", { exact: true }).click();
  await page
    .getByRole("button", { name: "Ask about this", exact: true })
    .click();
  await expect(page.locator(".direct-context")).toContainText("Jensen Huang");
  const question = "Where would you start with a city power grid?";
  await page.getByLabel("Ask the Council").fill(question);
  await page.getByLabel("Send question").click();
  await expect(page.locator(".reply")).toContainText(
    "Physical constraints on AI",
  );
  await page.locator(".basis summary").click();
  await expect(page.locator("mark")).toContainText("real hardware");
  await expect(page.getByText("Open source")).toHaveAttribute(
    "href",
    /^https:\/\/blogs.nvidia.com\//,
  );
  await page.getByText("Ask another mentor").click();
  await page.locator("dialog").getByText("Elon Musk").click();
  await expect(page.getByLabel("Ask the Council")).toHaveValue(question);
  await page.getByLabel("Send question").click();
  await expect(page.locator(".reply").last()).toContainText(
    "Tesla Master Plan",
  );
  await expect(page.locator(".reply").last()).not.toContainText("NVIDIA");
  await page.reload();
  await navigate(page, "History");
  await page.locator("button.history").first().click();
  await expect(page.locator(".basis summary")).toHaveCount(2);
  await expect(
    page.locator("main").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).resolves.toBe(true);
});
test("practice has four choices, explains the answer and resets", async ({
  page,
}) => {
  await navigate(page, "Academy");
  await page.getByText("Test yourself").click();
  await expect(page.locator(".recall>button")).toHaveCount(4);
  await page.locator(".recall>button").first().click();
  await expect(page.locator(".recall>.right")).toHaveCount(1);
  await expect(page.locator(".recall summary")).toHaveCount(1);
  await page.getByText("Next exercise").click();
  await expect(page.locator(".recall>button:enabled")).toHaveCount(4);
  await expect(page.locator(".recall")).toContainText("/ 1 correct");
});
