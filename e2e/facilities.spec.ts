import { adminLog } from "../backend/src/models/admin.ts";
import { randomUUID } from "node:crypto";
import { authModels } from "../backend/src/models/auth.ts";
import { facilityModel } from "../backend/src/models/facility.ts";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { connectDatabase } from "../backend/src/config/database.ts";
import { seedExamples } from "../backend/src/scripts/sampleFacilities.ts";
import { placesResponse } from "@accessplus/shared";

test.beforeAll(async () => {
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  try {
    await seedExamples(db);
  } finally {
    await db.close();
  }
});
test.beforeEach(async ({ page }) => {
  // Keep recurring checks independent of the public tile service.
  await page.route("https://tile.openstreetmap.org/**", (route) =>
    route.abort(),
  );
});
async function audit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map((v) => [
      v.id,
      v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}
test("filters, literal search, synchronized map selection and details", async ({
  page,
}) => {
  await page.goto("/explore");
  const results = page.getByRole("region", { name: "Facility results" });
  await expect(results.getByText("Egmore Reading Room")).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByLabel("Category").selectOption("Library");
  await page.getByLabel("Listed feature").selectOption("Ramp");
  await page.getByLabel("Access status").selectOption("verified");
  await expect(results.getByRole("listitem")).toHaveCount(1);
  const pin = page.locator(".place-pin");
  await expect(pin).toHaveCount(1);
  await pin.click();
  const row = results.getByRole("button", { name: /Egmore Reading Room/ });
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close selection" }).click();
  await row.click();
  await expect(page.locator(".place-pin.chosen")).toHaveCount(1);
  await page.locator(".map-selection a[href^='/facilities/']").click();
  await expect(
    page.getByRole("heading", { name: "Egmore Reading Room" }),
  ).toBeVisible();
  await expect(page.getByText("Pantheon Road, Egmore, Chennai")).toBeVisible();
  await expect(page.getByText("87 / 100")).toBeVisible();
  await expect(page.getByText("Accessible restroom")).toBeVisible();
  await expect(page.getByText(/Demo only/)).toBeVisible();
  await page.getByText("Explore places").click();
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  const field = page.getByRole("searchbox");
  await field.fill("not a facility");
  await field.press("Enter");
  await expect(page.getByText("No matching places")).toBeVisible();
  await expect(page.getByLabel("Category")).toHaveValue("");
  await expect(page.getByLabel("Listed feature")).toHaveValue("");
  await expect(page.getByLabel("Access status")).toHaveValue("");
  await field.fill("greams");
  await page.getByRole("button", { name: "Search facilities" }).click();
  await expect(results.getByText("Garden Lane Clinic")).toBeVisible();
  await expect(results.getByRole("listitem")).toHaveCount(1);
  await page
    .getByRole("link", { name: "Details for Garden Lane Clinic" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Garden Lane Clinic" }),
  ).toBeVisible();
});
test("pan, zoom, search current bounds, and use a browser location with a radius", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 13.0711, longitude: 80.2578 });
  await page.goto("/explore");
  await expect(page.locator(".place-pin").first()).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.locator(".map-canvas").focus();
  await page.keyboard.press("ArrowRight");
  const bounds = page.waitForResponse(
    (r) => r.url().includes("facilities?") && r.url().includes("bbox="),
  );
  await page.getByText("Search this area").click();
  const response = await bounds;
  const [w, s, e, n] = new URL(response.url()).searchParams
    .get("bbox")!
    .split(",")
    .map(Number) as [number, number, number, number];
  const { data } = placesResponse.parse(await response.json());
  expect(data.length).toBeGreaterThan(0);
  expect(
    data.every((p) => {
      const [x, y] = p.location.coordinates;
      return x >= w && x <= e && y >= s && y <= n;
    }),
  ).toBe(true);
  await page.getByRole("button", { name: "Map area" }).click();
  await page.getByText("Use my location").click();
  const nearby = page.waitForResponse(
    (r) =>
      r.url().includes("/facilities/nearby?") &&
      r.url().includes("radius=1000"),
  );
  await page.getByLabel("Search radius").selectOption("1000");
  const places = placesResponse.parse(await (await nearby).json()).data;
  expect(places[0]?.distance).toBeCloseTo(0);
  expect(places.every((p) => p.distance! <= 1000)).toBe(true);
  await expect(page.locator(".results li").first()).toContainText(
    "Egmore Reading Room",
  );
  await expect(page.locator(".results li").first()).toContainText("0 m");
});
test("mobile map, keyboard list alternative, fallback and accessible detail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/explore");
  await expect(page.getByText("Some map tiles are unavailable.")).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await audit(page);
  const details = page.getByRole("link", {
    name: "Details for Egmore Reading Room",
  });
  await details.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Egmore Reading Room" }),
  ).toBeVisible();
  await audit(page);
});
test("landing preview loads real nearby facilities and opens explore", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Preview Chennai map").click();
  await expect(
    page.locator(".preview .leaflet-marker-icon").first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open map" }).click();
  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
});

test("an administrator can create and update a facility from the browser", async ({
  page,
}) => {
  const db = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  const { User, Session } = authModels(db);
  const model = facilityModel(db);
  const email = randomUUID() + "@example.org";
  const name = "New park " + randomUUID();
  try {
    await page.goto("/register");
    await page.getByLabel("Your name").fill("Test editor");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(email)).toBeVisible();
    await page.goto("/admin/facilities/new");
    await expect(page.getByText("Administrator access required")).toBeVisible();
    await User.updateOne({ email }, { role: "admin" });
    await page.goto("/explore");
    await page.getByRole("link", { name: "Add place" }).click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Address").fill("Test Street");
    await page.getByLabel("Category").selectOption("Park");
    await page.getByLabel("Latitude").fill("52");
    await page.getByLabel("Longitude").fill("-3");
    await page.getByLabel("Ramp").check();
    await page.getByText("Save place").click();
    await expect(
      page.getByRole("heading", { name: "Unverified" }),
    ).toBeVisible();
    await page.getByText("Edit place").click();
    await page.getByLabel("Address").fill("Second Street");
    await page.getByText("Save place").click();
    await expect(page.getByText("Second Street")).toBeVisible();
    const saved = await model.findOne({ name }).orFail();
    expect(saved.location?.coordinates).toEqual([-3, 52]);
    expect(saved.features).toEqual(["Ramp"]);
    expect(saved.address).toBe("Second Street");
  } finally {
    await model.deleteMany({ name });
    const user = await User.findOne({ email });
    if (user) {
      await adminLog(db).deleteMany({ actorId: user._id });
      await Session.deleteMany({ user: user._id });
      await user.deleteOne();
    }
    await db.close();
  }
});

test("quick status buttons share the map and filter selection", async ({
  page,
}) => {
  await page.goto("/explore");
  const group = page.getByRole("group", {
    name: "Quick accessibility filters",
  });
  const button = group.getByRole("button", { name: "Verified accessible" });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".place-pin.verified").first()).toBeVisible();
  await expect(page.locator(".place-pin:not(.verified)")).toHaveCount(0);
  await page.getByRole("button", { name: /Filters/ }).click();
  await expect(page.getByLabel("Access status")).toHaveValue("verified");
  await button.click();
  await expect(page.getByLabel("Access status")).toHaveValue("");
  await expect(page.locator(".place-pin.blocked").first()).toBeVisible();
});
