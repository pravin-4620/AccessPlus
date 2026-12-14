import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { authModels } from "../backend/src/models/auth.ts";
import { connectDatabase } from "../backend/src/config/database.ts";
import { setTimeout as delay } from "node:timers/promises";

test("registration, automatic renewal, sign out, login and role changes", async ({
  page,
  context,
}) => {
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  const { User, Session } = authModels(db);
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  try {
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.getByLabel("Your name").fill("Mira Rao");
    await page.getByLabel("Email address").fill(email);
    const field = page.getByLabel("Password", { exact: true });
    await field.fill("short");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("status")).toContainText("12 characters");
    await field.fill(password);
    const registration = page.waitForResponse("**/auth/register");
    await page.getByRole("button", { name: "Create account" }).click();
    expect((await registration).status()).toBe(201);
    await expect(page.getByRole("heading", { name: "Mira Rao" })).toBeVisible();
    const user = await User.findOne({ email }).orFail();
    const first = await Session.findOne({ user: user._id }).orFail();
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Administrator access required" }),
    ).toBeVisible();
    await expect(page.getByText("User directory")).toHaveCount(0);
    // Wait for natural expiry of the four-second access cookie on the test API.
    await delay(4500);
    const renewed = page.waitForResponse("**/auth/refresh", { timeout: 8000 });
    await page.goto("/profile");
    expect((await renewed).status()).toBe(200);
    await expect(page.getByText(email)).toBeVisible();
    expect((await Session.findById(first._id))?.rotations).toBeGreaterThan(0);
    const other = await context.newPage();
    await other.goto("/profile");
    await expect(other.getByText(email)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(other).toHaveURL(/\/login$/);
    await other.close();
    expect((await Session.findById(first._id))?.revokedAt).toBeInstanceOf(Date);
    await page.reload();
    await page.getByLabel("Email address").fill(email);
    await field.fill(password);
    const login = page.waitForResponse("**/auth/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    expect((await login).status()).toBe(200);
    await expect(page.getByText(email)).toBeVisible();
    // Provision the test fixture directly. Registration never accepts roles.
    await User.updateOne({ _id: user._id }, { role: "admin" });
    await page.reload();
    const directory = page.waitForResponse("**/admin/users*");
    await page.getByRole("link", { name: "User directory" }).click();
    expect((await directory).status()).toBe(200);
    await expect(page.getByText(email)).toBeVisible();
    await User.updateOne({ _id: user._id }, { role: "user" });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Administrator access required" }),
    ).toBeVisible();
  } finally {
    const user = await User.findOne({ email });
    if (user) {
      await Session.deleteMany({ user: user._id });
      await user.deleteOne();
    }
    await db.close();
  }
});

test("credential forms reflow, support keyboard controls and pass axe", async ({
  page,
}) => {
  for (const path of ["/login", "/register"]) {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(path);
      const toggle = page.getByRole("button", { name: "Show password" });
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#password")).toHaveAttribute("type", "text");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    }
  }
});
