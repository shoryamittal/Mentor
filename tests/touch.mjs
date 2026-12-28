import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const p = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(11000);
  const touch = await p.context().newCDPSession(p);
  const swipe = async (y, x = 300) => {
    for (let i = 0; i < 12; i++) {
      await touch.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: x - i * 14, y }],
      });
      await p.waitForTimeout(25);
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  await p.goto("http://127.0.0.1:" + Number(process.env.PORT || 10000));
  await p.getByText("Skip for now").tap();
  await p.locator(".dock").getByText("Daily 1%").tap();
  await expect(p.locator(".stack")).toContainText("1 / 5");
  await swipe((await p.locator(".stack").boundingBox()).y + 115);
  await expect(p.locator(".stack")).toContainText("2 / 5");
  await swipe((await p.locator(".ritual h1").boundingBox()).y + 17, 183);
  await expect(p.locator("main h1")).toHaveText("Academy");
  await p.getByText("Constellation", { exact: true }).tap();
  const node = p.locator(".map g").nth(4);
  const name = (await node.getAttribute("aria-label")).split(" · ")[0];
  await node.tap();
  await expect(p.locator(".constellation h2")).toContainText(name);
  await p.getByText("Frameworks Lab", { exact: true }).tap();
  await p.locator(".tool-picker button").nth(3).tap();
  await p.getByPlaceholder("Give this canvas a name").fill("Presentation");
  await p.getByLabel("Stressor").fill("Questions after my talk");
  await p.getByRole("button", { name: "Add", exact: true }).tap();
  await p.getByText("Questions after my talk").tap();
  await p.getByText("Save canvas", { exact: true }).tap();
  await expect(p.locator(".lab .list")).toHaveCount(1);
  console.log("Touch gestures, dock, graph, control sorting and save passed");
} finally {
  await browser.close();
}
