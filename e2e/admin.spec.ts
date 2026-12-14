import { adminLog } from "../backend/src/models/admin.ts";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { reportResponse } from "@accessplus/shared";
import { connectDatabase } from "../backend/src/config/database.ts";
import { authModels } from "../backend/src/models/auth.ts";
import { reportModels } from "../backend/src/models/report.ts";
import { verificationModels } from "../backend/src/models/verification.ts";
import { facilityModel } from "../backend/src/models/facility.ts";
import { notificationModel } from "../backend/src/models/notification.ts";
const api = "http://localhost:15100/api/v1";
const headers = { Origin: "http://localhost:15174" };
test("admin reviews reports, audits decisions and manages member access", async ({
  page,
  browser,
}) => {
  test.setTimeout(75000);
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  const { User, Session } = authModels(db),
    { History, Report } = reportModels(db),
    { Verification, Transition } = verificationModels(db);
  const location = { type: "Point" as const, coordinates: [-3.18, 55.95] };
  const place = await facilityModel(db).create({
    name: "Hill Library " + randomUUID().slice(0, 4),
    category: "Library",
    address: "Test walk",
    demo: true,
    location,
  });
  const emails: string[] = [];
  async function signup(client: APIRequestContext) {
    const email = randomUUID() + "@example.org";
    emails.push(email);
    const response = await client.post(api + "/auth/register", {
      headers,
      data: { email, name: "Riya Shah", password: randomUUID() },
    });
    expect(response.status()).toBe(201);
  }
  const guest = await browser.newContext({ baseURL: headers.Origin });
  try {
    await signup(page.request);
    await User.updateOne({ email: emails[0] }, { role: "admin" });
    await signup(guest.request);
    const posted = await guest.request.post(api + "/reports", {
      headers,
      data: {
        feature: "Ramp",
        condition: "Unavailable",
        description: "The main entrance ramp is blocked by scaffolding.",
        location,
        facilityId: place.id,
        submissionId: randomUUID(),
        observedAt: new Date().toISOString(),
      },
    });
    expect(posted.status()).toBe(201);
    const url =
      api + "/reports/" + reportResponse.parse(await posted.json()).data.id;
    const check = await page.request.post(url + "/verify", {
      headers,
      data: { revision: 1 },
    });
    expect(check.status()).toBe(201);
    const visitor = await guest.newPage();
    await visitor.goto("/admin/reports");
    await expect(
      visitor.getByRole("heading", { name: "Administrator access required" }),
    ).toBeVisible();
    await visitor.goto("/notifications");
    const inbox = visitor.locator(".inbox li");
    await expect(inbox).toHaveCount(1);
    await expect(visitor.locator(".inbox-link")).toHaveAttribute(
      "data-live",
      "true",
    );
    await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
    await page.goto("/admin");
    await expect(
      page.locator(".ops-places").getByText(place.name, { exact: false }),
    ).toBeVisible();
    await expect(page.locator(".ops-marker").first()).toBeVisible();
    async function checkLayout() {
      for (const width of [320, 820, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        const audit = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(
          audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        ).toEqual([]);
      }
    }
    await checkLayout();
    async function tab(name: string) {
      await page.locator(".ops-tabs").getByText(name, { exact: true }).click();
      await expect(page.locator(".operations h1")).toHaveText(name);
    }
    async function search(value: string) {
      await page.getByRole("searchbox").fill(value);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page).toHaveURL(
        (url) => url.searchParams.get("q") === value,
      );
    }
    const reason = "Reviewed access " + randomUUID();
    async function decide(name: string) {
      await page.getByRole("button", { name, exact: true }).click();
      const field = page.getByLabel("Reason for audit log");
      await expect(field).toBeFocused();
      await field.fill(reason);
      await page.getByRole("button", { name: "Confirm decision" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await tab("Moderation");
    await search(place.name);
    await expect(page.locator(".ops-list li")).toHaveCount(1);
    await checkLayout();
    await decide("Hide report");
    await expect(page.getByText("Review recorded.")).toBeVisible();
    expect((await guest.request.get(url)).status()).toBe(404);
    await expect(inbox).toHaveCount(0);
    await page.getByRole("combobox").selectOption("hidden");
    await decide("Restore");
    expect((await guest.request.get(url)).status()).toBe(200);
    await expect(inbox).toHaveCount(1);
    await tab("Facilities");
    await search(place.name);
    await expect(page.locator(".ops-list li")).toHaveCount(1);
    await expect(page.getByText("Edit place", { exact: true })).toHaveAttribute(
      "href",
      "/admin/facilities/" + place.id,
    );
    await tab("User directory");
    await search(emails[1]!);
    await expect(page.locator(".ops-list li")).toHaveCount(1);
    await decide("Suspend");
    await decide("Reinstate");
    await tab("Audit log");
    await search(reason);
    await expect(page.locator(".ops-list h2")).toHaveText([
      "Account reinstated",
      "Account suspended",
      "Report restored",
      "Report hidden",
    ]);
    await page.getByText("Change details").first().click();
    await expect(page.getByText(/Administrator ID/).first()).toBeVisible();
  } finally {
    await guest.close();
    const ids = await User.find({ email: { $in: emails } }).distinct("_id");
    const reports = await Report.find({ facility: place._id }).distinct("_id");
    await adminLog(db).deleteMany({ actorId: { $in: ids } });
    await notificationModel(db).deleteMany({ report: { $in: reports } });
    await Verification.deleteMany({ report: { $in: reports } });
    await Transition.deleteMany({ facility: place._id });
    await History.deleteMany({ report: { $in: reports } });
    await Report.deleteMany({ facility: place._id });
    await place.deleteOne();
    await Session.deleteMany({ user: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    await db.close();
  }
});
