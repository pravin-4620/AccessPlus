import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => [
      v.id,
      v.nodes.map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}
async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
for (const width of [320, 820, 1440]) {
  test("reflow and accessibility at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    for (const url of ["/", "/how-it-works", "/guide", "/status", "/missing"]) {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await fits(page);
      await audit(page);
    }
  });
}
test("keyboard navigation, skip link, mobile disclosure and focus return", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const menu = page.getByRole("button", { name: "Open navigation" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Home" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole("link", { name: "Status guide", exact: true }).click();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
});
test("preferences persist, reset and preserve narrow layouts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Accessibility settings" });
  await trigger.click();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await audit(page);
  await fits(page);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/still/);
  for (const width of [320, 390, 540, 768, 912, 1101, 1440]) {
    await page.setViewportSize({ width, height: 780 });
    await fits(page);
  }
  await trigger.click();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("html")).not.toHaveClass(/large/);
});
test("status navigation and search, including empty results", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Explore statuses").click();
  await page.getByText("Partially accessible", { exact: true }).click();
  await expect(page.locator("#partial")).toBeFocused();
  const search = page.getByRole("searchbox");
  await search.fill("ramp");
  await expect(page.getByRole("article")).toHaveCount(1);
  await search.fill("no matches");
  await expect(page.getByRole("status")).toContainText("No matching");
  await page.getByText("Clear search").click();
  await expect(page.getByRole("article")).toHaveCount(6);
});

test("city illustration respects system and in-app motion preferences", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/login");
  const wheel = page.locator(".ride-wheel");
  await expect(wheel).toHaveCSS("animation-name", "wheel-in");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(wheel).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("button", { name: "Accessibility settings" }).click();
  await page.getByRole("checkbox", { name: "Reduce motion" }).check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(wheel).toHaveCSS("animation-name", "none");
  await page.goto("/");
  await expect(page.locator(".ride-pin")).toHaveCSS("animation-name", "none");
});
