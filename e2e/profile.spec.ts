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
test("profile reflects real contributions, reputation and resolution across sessions", async ({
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
    name: "Riverside Library " + randomUUID().slice(0, 4),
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
    await page.goto("/profile");
    await expect(page.getByText("No observations here yet.")).toBeVisible();
    await expect(page.locator(".impact dd")).toHaveText(["0", "0", "0", "0"]);
    const edit = page.getByRole("button", { name: "Edit profile" });
    await edit.click();
    const name = page.getByLabel("Display name");
    await expect(name).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
    await edit.click();
    await name.fill("  ");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Enter your name.")).toBeVisible();
    await name.fill("Mira Sen");
    await name.press("Enter");
    await expect(page.getByText("Profile updated.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Mira Sen" })).toBeVisible();
    await expect(page.locator(".inbox-link")).toHaveAttribute(
      "data-live",
      "true",
    );
    await page.request.post(api + "/auth/refresh", { headers, data: {} });
    const posted = await page.request.post(api + "/reports", {
      headers,
      data: {
        feature: "Ramp",
        condition: "Unavailable",
        description: "The main entrance ramp has been closed for repairs.",
        observedAt: new Date().toISOString(),
        location,
        facilityId: place.id,
        submissionId: randomUUID(),
      },
    });
    expect(posted.status()).toBe(201);
    const report = reportResponse.parse(await posted.json()).data;
    await expect(page.locator(".impact dd")).toHaveText(["1", "0", "0", "1"]);
    await signup(guest.request);
    const url = api + "/reports/" + report.id;
    const check = await guest.request.post(url + "/verify", {
      headers,
      data: { revision: 1 },
    });
    expect(check.status()).toBe(201);
    await expect(page.locator(".standing-score strong")).toHaveText("1");
    const visitor = await guest.newPage();
    await visitor.goto("/profile");
    await visitor.getByRole("button", { name: "My checks" }).click();
    await expect(visitor.getByText("Confirmed an observation")).toBeVisible();
    await expect(visitor.locator(".impact dd")).toHaveText([
      "0",
      "1",
      "0",
      "1",
    ]);
    await expect(visitor.locator(".standing-score strong")).toHaveText("0");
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
      if (process.env.PROFILE_PREVIEW)
        await page.screenshot({
          path: ".local/profile" + width + ".png",
          fullPage: true,
        });
    }
    await page.setViewportSize({ width: 320, height: 880 });
    await page.getByRole("button", { name: "Accessibility settings" }).click();
    await page.getByLabel("Larger text").check();
    await page.getByLabel("High contrast").check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Done" })
      .click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.setViewportSize({ width: 1366, height: 900 });
    for (let i = 0; i < 2; i++) {
      const observer = await browser.newContext();
      try {
        await signup(observer.request);
        const vote = await observer.request.post(url + "/resolve", {
          headers,
          data: { revision: 1 },
        });
        expect(vote.status()).toBe(201);
        if (i === 0)
          await expect(page.locator(".impact dd")).toHaveText([
            "1",
            "0",
            "0",
            "1",
          ]);
      } finally {
        await observer.close();
      }
    }
    await expect(page.locator(".impact dd")).toHaveText(["1", "0", "1", "1"]);
    await expect(page.locator(".standing-score strong")).toHaveText("0");
    await page.getByRole("button", { name: "Resolved", exact: true }).click();
    await expect(
      page.getByText("Community confirmed resolution"),
    ).toBeVisible();
    await page.getByRole("button", { name: "All activity" }).click();
    await expect(page.locator(".activity-log li")).toHaveCount(2);
    await page.getByText("Submitted a report").click();
    await expect(page).toHaveURL(new RegExp(report.id + "$"));
  } finally {
    await guest.close();
    const ids = await User.find({ email: { $in: emails } }).distinct("_id");
    const reports = await Report.find({ facility: place._id }).distinct("_id");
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
