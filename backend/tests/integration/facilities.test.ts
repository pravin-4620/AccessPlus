import { adminLog } from "../../src/models/admin.ts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import request from "supertest";
import { placesResponse, facilityResponse } from "@accessplus/shared";
import { createApp } from "../../src/app.ts";
import { connectDatabase } from "../../src/config/database.ts";
import { authModels } from "../../src/models/auth.ts";
import { facilityModel } from "../../src/models/facility.ts";
import { facilities } from "../../src/services/facilities.ts";
import { seedExamples } from "../../src/scripts/sampleFacilities.ts";
import { secrets } from "../settings.ts";
const env = {
  ...secrets,
  NODE_ENV: "test" as const,
  PORT: 15100,
  CLIENT_URL: "http://localhost:15174",
  MONGODB_URI:
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
};
const db = await connectDatabase(env.MONGODB_URI);
const model = facilityModel(db);
const { User, Session } = authModels(db);
const agent = request.agent(createApp(db, env));
const api = "/api/v1/facilities";
const email = randomUUID() + "@example.org";
const sample = {
  name: "Trial " + randomUUID(),
  address: "Test Street",
  category: "Park",
  location: { type: "Point", coordinates: [-3, 52] },
  features: ["Ramp"],
};
beforeAll(async () => {
  await seedExamples(db);
});
afterAll(async () => {
  await model.deleteMany({ name: sample.name });
  const user = await User.findOne({ email });
  if (user) {
    await adminLog(db).deleteMany({ actorId: user._id });
    await Session.deleteMany({ user: user._id });
    await user.deleteOne();
  }
  await db.close();
});
test("2dsphere proximity uses metres and returns closest first", async () => {
  expect(
    (await model.collection.indexes()).some(
      (i) => i.key.location === "2dsphere",
    ),
  ).toBe(true);
  const near = async (radius: number) =>
    placesResponse.parse(
      (
        await agent
          .get(api + "/nearby")
          .query({ lat: 13.0711, lng: 80.2578, radius })
          .expect(200)
      ).body,
    );
  const close = await near(25);
  expect(close.data.map((p) => p.name)).toEqual(["Egmore Reading Room"]);
  expect(close.data[0]?.distance).toBeCloseTo(0);
  const further = await near(2000);
  const distances = further.data.map((p) => p.distance!);
  expect(distances.length).toBeGreaterThan(2);
  expect(distances).toEqual([...distances].sort((a, b) => a - b));
  expect(Math.max(...distances)).toBeLessThanOrEqual(2000);
});
test("bounds, literal search, combined filters, pagination and production exclusion", async () => {
  const result = placesResponse.parse(
    (
      await agent
        .get(api)
        .query({
          bbox: "80.257,13.071,80.258,13.072",
          q: "egmore",
          feature: "Ramp",
          status: "verified",
          category: "Library",
        })
        .expect(200)
    ).body,
  );
  expect(result.meta.total).toBe(1);
  const place = result.data[0]!;
  const details = await agent.get(api + "/" + place.id).expect(200);
  expect(facilityResponse.parse(details.body).data).toEqual(place);
  await expect(facilities(db, true).detail(place.id)).rejects.toMatchObject({
    status: 404,
  });
  expect((await agent.get(api).query({ q: ".*" })).body.data).toHaveLength(0);
  const page = await agent
    .get(api)
    .query({ q: "Chennai", limit: 1, page: 2 })
    .expect(200);
  expect(page.body.meta.page).toBe(2);
  expect(page.body.meta.total).toBeGreaterThan(1);
  expect(page.body.data).toHaveLength(1);
});
test.each([
  "/nearby?lat=100&lng=1",
  "/nearby?lat=1&lng=1&radius=-10",
  "?bbox=1,2,0,3",
  "?category=invalid",
  "/oops",
  "?page=0",
])("rejects invalid input %s", async (suffix) => {
  await agent.get(api + suffix).expect(400);
});
test("creation and editing require current admin privileges", async () => {
  const post = () => agent.post(api).set("Origin", env.CLIENT_URL);
  await post().send(sample).expect(401);
  await agent
    .post("/api/v1/auth/register")
    .set("Origin", env.CLIENT_URL)
    .send({ name: "Tester", email, password: randomUUID() })
    .expect(201);
  await post().send(sample).expect(403);
  await User.updateOne({ email }, { role: "admin" });
  await post()
    .send({ ...sample, location: { type: "Point", coordinates: [1, 200] } })
    .expect(400);
  const created = facilityResponse.parse(
    (await post().send(sample).expect(201)).body,
  ).data;
  expect(created.status).toBe("unknown");
  await post().send(sample).expect(409);
  const patch = () =>
    agent.patch(api + "/" + created.id).set("Origin", env.CLIENT_URL);
  await patch().send({ status: "verified" }).expect(400);
  await patch().send({ address: "New Street" }).expect(200);
  expect((await agent.get(api + "/" + created.id)).body.data.address).toBe(
    "New Street",
  );
  await User.updateOne({ email }, { role: "user" });
  await patch().send({ address: "Changed" }).expect(403);
});
