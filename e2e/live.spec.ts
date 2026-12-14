import { randomUUID } from "node:crypto";
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { reportResponse } from "@accessplus/shared";
import { connectDatabase } from "../backend/src/config/database.ts";
import { authModels } from "../backend/src/models/auth.ts";
import { reportModels } from "../backend/src/models/report.ts";
import { facilityModel } from "../backend/src/models/facility.ts";
import { notificationModel } from "../backend/src/models/notification.ts";
import { verificationModels } from "../backend/src/models/verification.ts";

const origin = "http://localhost:15174",
  api = "http://localhost:15100/api/v1";
const headers = { Origin: origin };
async function signup(page: Page, email: string) {
  const response = await page.request.post(api + "/auth/register", {
    headers,
    data: { name: "Local observer", email, password: randomUUID() },
  });
  expect(response.status()).toBe(201);
}
const bell = (page: Page) => page.getByRole("link", { name: /^Notifications/ });
test("signed-in observers see map changes, reconnect and receive private notifications without reloading", async ({
  browser,
  page,
}) => {
  test.setTimeout(60000);
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  const { User, Session } = authModels(db),
    { Transition, Verification } = verificationModels(db),
    { Report, History } = reportModels(db);
  const location = { type: "Point" as const, coordinates: [-0.118, 51.508] };
  const facility = await facilityModel(db).create({
    name: "Live reading room " + randomUUID().slice(0, 6),
    category: "Library",
    address: "Test street",
    demo: true,
    location,
  });
  const emails = [
    randomUUID() + "@example.org",
    randomUUID() + "@example.org",
  ] as const;
  const context = await browser.newContext({ baseURL: origin });
  const observer = await context.newPage();
  try {
    await signup(observer, emails[1]);
    await observer.route("https://tile.openstreetmap.org/**", (route) =>
      route.abort(),
    );
    const connections: WebSocketRoute[] = [];
    await observer.routeWebSocket(/socket\.io/, (ws) => {
      ws.connectToServer();
      connections.push(ws);
    });
    await observer.goto("/facilities/" + facility.id);
    await expect(bell(observer)).toHaveAttribute("data-live", "true");
    await expect(observer.locator(".place-pin.unknown")).toHaveCount(1);
    // Start the short-lived author session after the observer finishes loading.
    await signup(page, emails[0]);
    const posted = await page.request.post(api + "/reports", {
      headers,
      data: {
        facilityId: facility.id,
        location,
        submissionId: randomUUID(),
        feature: "Ramp",
        condition: "Unavailable",
        description: "The ramp has a locked gate at the end.",
        observedAt: new Date().toISOString(),
      },
    });
    expect(posted.status()).toBe(201);
    const item = reportResponse.parse(await posted.json()).data;
    await expect(observer.locator(".place-pin.blocked")).toHaveCount(1);
    await expect(observer.getByText(item.description)).toBeVisible();
    await expect.poll(() => connections.length).toBeGreaterThan(0);
    const renewed = await page.request.post(api + "/auth/refresh", {
      headers,
      data: {},
    });
    expect(renewed.status()).toBe(200);
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await observer.route("**/socket.io/**", async (route) => {
      await gate;
      await route.continue();
    });
    await connections[0]!.close();
    await expect(bell(observer)).toHaveAttribute("data-live", "false");
    try {
      const updated = await page.request.patch(api + "/reports/" + item.id, {
        headers,
        data: { revision: 1, condition: "Limited access" },
      });
      expect(updated.status()).toBe(200);
      await expect(observer.locator(".place-pin.blocked")).toHaveCount(1);
    } finally {
      resume();
    }
    await expect(observer.locator(".place-pin.partial")).toHaveCount(1, {
      timeout: 12000,
    });
    await expect(bell(observer)).toHaveAttribute("data-live", "true", {
      timeout: 12000,
    });
    await expect.poll(() => connections.length).toBeGreaterThan(1);
    await page.goto("/reports/" + item.id);
    await expect(bell(page)).toHaveAttribute("data-live", "true");
    await observer.getByText(item.description).click();
    await observer.getByRole("button", { name: "Dispute report" }).click();
    await expect(observer.getByText("Check recorded.")).toBeVisible();
    await expect(
      page.getByText("Disputed information", { exact: true }),
    ).toBeVisible();
    await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
    await expect(bell(observer)).toHaveAccessibleName(
      "Notifications, 0 unread",
    );
    await bell(page).click();
    await expect(
      page.getByRole("heading", { name: "Report disputed" }),
    ).toBeVisible();
    await expect(page.locator(".inbox li")).toHaveCount(1);
    await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
    for (const width of [320, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    }
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
    const tab = await page.context().newPage();
    await tab.goto("/notifications");
    await expect(bell(tab)).toHaveAttribute("data-live", "true");
    await expect(
      tab.getByRole("button", { name: "Mark as read" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark as read" }).click();
    await expect(bell(tab)).toHaveAccessibleName("Notifications, 0 unread");
    await expect(tab.getByText("Read", { exact: true })).toBeVisible();
    await tab.close();
    await page.getByRole("link", { name: /Live reading room/ }).click();
    await expect(page).toHaveURL(new RegExp(item.id + "$"));
  } finally {
    await context.close();
    const users = await User.find({ email: { $in: emails } }).distinct("_id");
    const reports = await Report.find({ facility: facility._id }).distinct(
      "_id",
    );
    await notificationModel(db).deleteMany({ report: { $in: reports } });
    await Verification.deleteMany({ report: { $in: reports } });
    await Transition.deleteMany({ facility: facility._id });
    await History.deleteMany({ report: { $in: reports } });
    await Report.deleteMany({ facility: facility._id });
    await facility.deleteOne();
    await Session.deleteMany({ user: { $in: users } });
    await User.deleteMany({ _id: { $in: users } });
    await db.close();
  }
});
