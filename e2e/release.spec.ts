import { firstAdmin } from "../backend/src/scripts/firstAdmin.ts";
import { adminLog } from "../backend/src/models/admin.ts";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { failure, health } from "@accessplus/shared";
import { authModels } from "../backend/src/models/auth.ts";
import { connectDatabase } from "../backend/src/config/database.ts";

test("compiled web app serves deep links, hashed assets and distinct API errors", async ({
  page,
  request,
  baseURL,
}) => {
  const ready = page.waitForResponse(baseURL + "/api/v1/health");
  const doc = await page.goto("/status");
  expect(doc?.headers()["cache-control"]).toBe("no-cache");
  expect(health.parse(await (await ready).json()).data.database).toBe(
    "connected",
  );
  await expect(page.getByText("API ready · MongoDB connected")).toBeVisible();
  const asset = await page
    .locator('script[type="module"]')
    .first()
    .getAttribute("src");
  expect(asset).toMatch(/^\/assets\/.+\.js$/);
  const script = await request.get(asset!);
  expect(script.headers()["cache-control"]).toContain("immutable");
  expect((await request.get("/city.webp")).headers()["content-type"]).toBe(
    "image/webp",
  );
  for (const path of ["/api/v1/unknown", "/assets/missing.js"]) {
    const res = await request.get(path, { headers: { Accept: "text/html" } });
    expect(res.status()).toBe(404);
    expect(failure.parse(await res.json()).errors[0]?.code).toBe("NOT_FOUND");
  }
});

test("same-origin registration establishes a live session on the compiled server", async ({
  page,
}) => {
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  const { User, Session } = authModels(db);
  const password = randomUUID();
  const email = randomUUID() + "@example.org";
  try {
    await page.goto("/register");
    await page.getByLabel("Your name").fill("Release Tester");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(
      page.getByRole("heading", { name: "Release Tester" }),
    ).toBeVisible();
    await expect(page.locator(".inbox-link")).toHaveAttribute(
      "data-live",
      "true",
    );
    await page.reload();
    await expect(page.getByText(email)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Administration" }),
    ).toHaveCount(0);
    expect(await firstAdmin(db, "missing-" + email)).toBe("missing");
    expect(await firstAdmin(db, email)).toBe("created");
    expect(await firstAdmin(db, email)).toBe("exists");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator(".ops-band")).toBeVisible();
    await page.getByRole("link", { name: "Audit log" }).click();
    await expect(
      page.getByRole("heading", { name: "Local administrator configured" }),
    ).toBeVisible();
  } finally {
    const user = await User.findOne({ email });
    if (user) {
      await adminLog(db).deleteMany({ targetId: user._id });
      await Session.deleteMany({ user: user._id });
      await user.deleteOne();
    }
    await db.close();
  }
});

test("a failed route download leaves navigation usable and reload recovers", async ({
  page,
}) => {
  await page.route("**/assets/Readiness-*.js", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/status");
  await expect(page.getByRole("alert")).toContainText(
    "This page couldn’t load",
  );
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.getByRole("button", { name: "Reload page" }).click();
  await expect(page.getByText("API ready · MongoDB connected")).toBeVisible();
});
