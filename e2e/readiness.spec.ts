import { test, expect } from "@playwright/test";
import { health } from "@accessplus/shared";
test("renders the live API timestamp and recovers after going offline", async ({
  page,
  context,
}) => {
  await page.goto("/status");
  const status = page.getByRole("status");
  await expect(status).toContainText("API ready · MongoDB connected");
  const first = await page.locator("time").getAttribute("datetime");
  const retry = page.getByRole("button", { name: "Check again" });
  await context.setOffline(true);
  await expect(page.getByRole("alert")).toContainText("You’re offline");
  await retry.click();
  await expect(status).toContainText("Cannot reach the AccessPlus API");
  await expect(page.locator("time")).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.getByRole("alert")).toHaveCount(0);
  // Wait for automatic reconnect to finish before checking the manual retry.
  await expect(status).toContainText("API ready · MongoDB connected");
  await expect(page.locator("time")).not.toHaveAttribute("datetime", first!);
  const response = page.waitForResponse("http://localhost:15100/api/v1/health");
  await retry.click();
  const result = await response;
  expect(result.status()).toBe(200);
  const { data } = health.parse(await result.json());
  expect(data.checkedAt).not.toBe(first);
  await expect(page.locator("time")).toHaveAttribute(
    "datetime",
    data.checkedAt,
  );
});
