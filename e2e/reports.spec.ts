import { preserveDemo } from "../backend/tests/restore.ts";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
import { authModels } from "../backend/src/models/auth.ts";
import { reportModels } from "../backend/src/models/report.ts";
import { connectDatabase } from "../backend/src/config/database.ts";
import { seedExamples } from "../backend/src/scripts/sampleFacilities.ts";
import { reportResponse } from "@accessplus/shared";
import { cloudTestSettings } from "../backend/tests/cloud.ts";
import { evidence } from "../backend/src/services/evidence.ts";
import { secrets } from "../backend/tests/settings.ts";
const live = process.env.LIVE_CLOUDINARY === "1";
const env = {
  ...secrets,
  NODE_ENV: "test" as const,
  PORT: 15100,
  CLIENT_URL: "http://localhost:15174",
  MONGODB_URI:
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
};
const placeId = "aa0400000000000000000000";
async function register(page: Page, email: string) {
  await page.getByLabel("Your name").fill("Field observer");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
}
test("report flow with photo, nearby and facility feeds, edits and ownership", async ({
  page,
  browser,
  context,
}) => {
  test.setTimeout(100000);
  const db = await connectDatabase(env.MONGODB_URI);
  const { User, Session } = authModels(db);
  const { Report, History } = reportModels(db);
  const emails = [
    randomUUID() + "@example.org",
    randomUUID() + "@example.org",
  ] as const;
  const guest = await browser.newContext({ baseURL: env.CLIENT_URL });
  await seedExamples(db);
  const restore = await preserveDemo(db);
  try {
    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.abort(),
    );
    await page.goto("/facilities/" + placeId);
    await page.getByRole("link", { name: "Add report" }).click();
    await page.getByRole("link", { name: "Create an account" }).click();
    await register(page, emails[0]);
    await expect(
      page.getByRole("heading", { name: "Add a report" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Egmore Reading Room" }),
    ).toBeVisible();
    await page.getByText("Change place").click();
    await page.getByRole("searchbox").fill("Pantheon");
    await page.getByRole("button", { name: "Search facilities" }).click();
    await page.getByRole("button", { name: /Egmore Reading Room/ }).click();
    await page.getByLabel("Accessibility feature").selectOption("Elevator");
    await page.getByLabel("Unavailable").check();
    const description = "East elevator is out of service on the ground floor.";
    await page.getByLabel("What did you observe?").fill(description);
    for (const width of [320, 1366]) {
      await page.setViewportSize({ width, height: 880 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
      if (process.env.REPORT_PREVIEW)
        await page.screenshot({
          path: ".local/report" + width + ".jpg",
          fullPage: true,
        });
    }
    const photo = {
      name: "test.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 120, height: 100, channels: 3, background: "#c1f443" },
      })
        .png()
        .toBuffer(),
    };
    await page.locator("input[type=file]").setInputFiles({
      name: "invalid.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image"),
    });
    await expect(
      page.getByText("Choose a JPEG, PNG or WebP file up to 5 MB."),
    ).toBeVisible();
    await page.locator("input[type=file]").setInputFiles(photo);
    await expect(page.getByAltText("Selected photo preview")).toBeVisible();
    const submit = page.getByRole("button", { name: "Submit report" });
    await submit.click();
    await expect(page.getByRole("checkbox")).toBeFocused();
    await page.getByRole("checkbox").check();
    if (!live) {
      const failed = page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          r.url().endsWith("/reports") &&
          r.status() !== 401,
      );
      await submit.click();
      expect((await failed).status()).toBe(503);
      await expect(
        page.getByText(/Cloudinary is not configured/),
      ).toBeVisible();
      await page.getByText("Remove selection").click();
      await expect(page.getByLabel("What did you observe?")).toHaveValue(
        description,
      );
    }
    const created = page.waitForResponse(
      (r) =>
        r.status() !== 401 &&
        r.request().method() === "POST" &&
        r.url().endsWith("/reports"),
      { timeout: 45000 },
    );
    await submit.click();
    const res = await created;
    expect(res.status()).toBe(201);
    const item = reportResponse.parse(await res.json()).data;
    await expect(page.getByText("Report submitted.")).toBeVisible();
    if (live) {
      expect(item.photoUrl).toMatch(/^https:\/\//);
      await expect
        .poll(
          () =>
            page
              .locator(".entry img")
              .evaluate((i) => (i as HTMLImageElement).naturalWidth),
          { timeout: 20000 },
        )
        .toBe(120);
    }
    const other = await guest.newPage();
    await other.goto("/reports/" + item.id);
    await expect(other.getByText(description)).toBeVisible();
    await expect(other.getByText("Edit report")).toHaveCount(0);
    await other.goto("/register");
    await register(other, emails[1]);
    await expect(other.getByText(emails[1])).toBeVisible();
    await other.goto("/reports/" + item.id);
    await other.setViewportSize({ width: 320, height: 860 });
    await other.getByRole("button", { name: "Dispute report" }).click();
    await expect(other.getByText("Check recorded.")).toBeVisible();
    await expect(
      other.getByText("Disputed information", { exact: true }),
    ).toBeVisible();
    expect(
      await other.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    const audit = await new AxeBuilder({ page: other })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
    await other.goto("/reports/" + item.id + "/edit");
    await expect(
      other.getByText("Only the author can edit this report."),
    ).toBeVisible();
    await page.getByText("Edit report").click();
    if (live) {
      const replacement = await sharp({
        create: { width: 160, height: 120, channels: 3, background: "#17643e" },
      })
        .webp()
        .toBuffer();
      await page.locator("input[type=file]").setInputFiles({
        name: "replacement.webp",
        mimeType: "image/webp",
        buffer: replacement,
      });
      await page.getByRole("checkbox", { name: /confirm/ }).check();
      await page.getByText("Save changes").click();
      await expect(page.getByText("Report updated.")).toBeVisible({
        timeout: 45000,
      });
      await page.reload();
      const image = page.locator(".entry img");
      await expect(image).toBeVisible({ timeout: 20000 });
      await expect
        .poll(
          () => image.evaluate((i) => (i as HTMLImageElement).naturalWidth),
          { timeout: 20000 },
        )
        .toBe(160);
      expect(await image.getAttribute("src")).not.toBe(item.photoUrl);
      await page.getByText("Edit report").click();
    }
    const corrected = "The lift at the east entrance is open again.";
    await page.getByLabel("What did you observe?").fill(corrected);
    await page.getByLabel("Accessible", { exact: true }).check();
    if (live) await page.getByText("Remove existing photo").check();
    await page.getByRole("checkbox", { name: /confirm/ }).check();
    // A 401 on the short test access lifetime triggers automatic renewal and a retry.
    const changed = page.waitForResponse(
      (r) =>
        r.status() !== 401 &&
        r.request().method() === "PATCH" &&
        r.url().endsWith(item.id),
      { timeout: 45000 },
    );
    await page.getByText("Save changes").click();
    expect((await changed).status()).toBe(200);
    await expect(page.getByText("Report updated.")).toBeVisible();
    await page.reload();
    await expect(page.getByText(corrected)).toBeVisible();
    await expect(page.locator(".entry img")).toHaveCount(0);
    expect(await History.countDocuments({ report: item.id })).toBe(
      live ? 3 : 2,
    );
    expect((await Report.findById(item.id))?.photo).toBeNull();
    await page.getByText("Egmore Reading Room").click();
    await expect(page.getByText(corrected)).toBeVisible();
    await other.goto("/reports/" + item.id);
    await other.getByRole("button", { name: "Confirm report" }).click();
    await expect(other.getByText("Check recorded.")).toBeVisible();
    await other.getByText("Egmore Reading Room").click();
    await expect(
      other.getByRole("heading", { name: "Verified accessible" }),
    ).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByText(corrected)).toBeVisible();
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 13.0711, longitude: 80.2578 });
    await page.goto("/reports");
    await page.getByText("Reports near me").click();
    await expect(page.getByText("Within 3 km")).toBeVisible();
    await expect(page.getByText(corrected)).toBeVisible();
  } finally {
    await guest.close();
    const ids = await User.find({ email: { $in: emails } }).distinct("_id");
    const filter = { $in: ids };
    if (live) {
      const storage = evidence({ ...env, ...cloudTestSettings() });
      for (const r of await Report.find({ author: filter }))
        if (r.photo) await storage.discard(r.photo);
    }
    await restore(ids);
    await History.deleteMany({ actor: filter });
    await Report.deleteMany({ author: filter });
    await Session.deleteMany({ user: filter });
    await User.deleteMany({ _id: filter });
    await db.close();
  }
});

test("two independent visitors close a barrier and the place returns to unverified", async ({
  browser,
  page,
}) => {
  test.setTimeout(60000);
  const db = await connectDatabase(env.MONGODB_URI);
  const { User, Session } = authModels(db);
  const { Report, History } = reportModels(db);
  await seedExamples(db);
  const restore = await preserveDemo(db);
  const emails = Array.from({ length: 3 }, () => randomUUID() + "@example.org");
  const headers = { Origin: env.CLIENT_URL };
  const api = "http://localhost:15100/api/v1";
  const guest = await browser.newContext({ baseURL: env.CLIENT_URL });
  try {
    const other = await guest.newPage();
    const mapUrl = "/explore?map=13.0711,80.2578,16&place=" + placeId;
    const preview = (viewer: Page) =>
      viewer.locator(".map-selection .report-peek");
    await other.goto("/register");
    await register(other, emails[2]!);
    await expect(other.getByText(emails[2]!)).toBeVisible();
    await other.goto(mapUrl);
    await expect(other.locator(".map-selection")).toContainText(
      "Egmore Reading Room",
    );
    await expect(other.locator('[data-live="true"]').first()).toBeAttached();
    await expect(preview(other)).toHaveCount(0);
    const create = await page.request.post(api + "/auth/register", {
      headers,
      data: {
        name: "Barrier reporter",
        email: emails[0],
        password: randomUUID(),
      },
    });
    expect(create.status()).toBe(201);
    const posted = await page.request.post(api + "/reports", {
      headers,
      data: {
        facilityId: placeId,
        location: { type: "Point", coordinates: [80.2578, 13.0711] },
        submissionId: randomUUID(),
        feature: "Ramp",
        condition: "Unavailable",
        description: "A delivery van is blocking the ramp.",
        observedAt: new Date().toISOString(),
      },
    });
    expect(posted.status()).toBe(201);
    const item = reportResponse.parse(await posted.json()).data;
    const url = "/reports/" + item.id;
    await expect(preview(other)).toContainText("Reported by Barrier reporter");
    await expect(other.locator(".results .report-peek")).toContainText(
      item.description,
    );
    await page.context().clearCookies();
    await page.goto("/register");
    await register(page, emails[1]!);
    await expect(page.getByText(emails[1]!)).toBeVisible();
    await page.goto(mapUrl);
    for (const [i, visitor] of [page, other].entries()) {
      if (i === 1)
        await expect(preview(other)).toContainText("Clearance pending");
      await preview(visitor).click();
      await expect(visitor).toHaveURL(url);
      await expect(
        visitor.locator(".entry").getByText("Reported by Barrier reporter"),
      ).toBeVisible();
      await visitor.getByRole("button", { name: "Barrier cleared" }).click();
      await expect(visitor.getByText("Check recorded.")).toBeVisible();
      if (i === 0) {
        await expect(visitor.getByText(/1 of 2 clear checks/)).toBeVisible();
        await visitor.getByText("View on Explore").click();
        await expect(preview(visitor)).toContainText("Clearance pending");
        await expect(
          visitor.locator('[data-live="true"]').first(),
        ).toBeAttached();
      }
    }
    await expect(preview(page)).toContainText("Resolved");
    await other.reload();
    await expect(other.getByText("Resolved", { exact: true })).toBeVisible();
    await expect(
      other.getByRole("button", { name: "Barrier cleared" }),
    ).toHaveCount(0);
    await other.getByText("Egmore Reading Room").click();
    await expect(
      other.getByRole("heading", { name: "Unverified" }),
    ).toBeVisible();
  } finally {
    await guest.close();
    const ids = await User.find({ email: { $in: emails } }).distinct("_id");
    await restore(ids);
    await History.deleteMany({ actor: { $in: ids } });
    await Report.deleteMany({ author: { $in: ids } });
    await Session.deleteMany({ user: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
