import { randomUUID } from "node:crypto";
import { test, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  adminReports,
  analyticsResponse,
  reportResponse,
} from "@accessplus/shared";
import { adminLog } from "../../src/models/admin.ts";
import { authModels } from "../../src/models/auth.ts";
import { facilityModel } from "../../src/models/facility.ts";
import { reportModels } from "../../src/models/report.ts";
import { verificationModels } from "../../src/models/verification.ts";
import { notificationModel } from "../../src/models/notification.ts";
import { connectDatabase } from "../../src/config/database.ts";
import { createApp } from "../../src/app.ts";
import { secrets } from "../settings.ts";
const origin = "http://localhost:15174",
  api = "/api/v1",
  base = api + "/admin";
const env = {
  ...secrets,
  NODE_ENV: "test" as const,
  CLIENT_URL: origin,
  PORT: 15100,
  MONGODB_URI:
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
};
const db = await connectDatabase(env.MONGODB_URI);
const app = createApp(db, env);
const { User, Session } = authModels(db),
  { Report, History } = reportModels(db),
  { Verification, Transition } = verificationModels(db);
const admin = request.agent(app),
  member = request.agent(app),
  visitor = request.agent(app);
const label = "Civic hall " + randomUUID();
const location = { type: "Point" as const, coordinates: [-8.2, 45.5] };
const accounts = [admin, member, visitor].map((agent) => ({
  agent,
  email: randomUUID() + "@example.org",
  password: randomUUID(),
}));
let adminId: string, memberId: string, facilityId: string;
const refresh = (agent: typeof admin) =>
  agent
    .post(api + "/auth/refresh")
    .set("Origin", origin)
    .send({})
    .expect(200);
beforeAll(async () => {
  await Promise.all(
    accounts.map(async ({ agent, email, password }) => {
      const result = await agent
        .post(api + "/auth/register")
        .set("Origin", origin)
        .send({ name: "Admin test", email, password })
        .expect(201);
      if (agent === admin) adminId = result.body.data.id;
      if (agent === member) memberId = result.body.data.id;
    }),
  );
  await User.updateOne({ _id: adminId }, { role: "admin" });
  const created = await admin
    .post(api + "/facilities")
    .set("Origin", origin)
    .send({
      name: label,
      address: "Central street",
      category: "Civic",
      features: ["Ramp"],
      location,
    })
    .expect(201);
  facilityId = created.body.data.id;
});
afterAll(async () => {
  const ids = await User.find({
    email: { $in: accounts.map((a) => a.email) },
  }).distinct("_id");
  const reports = await Report.find({ author: { $in: ids } }).distinct("_id");
  await notificationModel(db).deleteMany({ report: { $in: reports } });
  await Transition.deleteMany({ actor: { $in: ids } });
  await Verification.deleteMany({ report: { $in: reports } });
  await History.deleteMany({ report: { $in: reports } });
  await Report.deleteMany({ author: { $in: ids } });
  await facilityModel(db).deleteMany({ name: label });
  await adminLog(db).deleteMany({ actorId: { $in: ids } });
  await Session.deleteMany({ user: { $in: ids } });
  await User.deleteMany({ _id: { $in: ids } });
  await db.close();
});
test("all admin reads and writes require active administrators", async () => {
  for (const path of ["/analytics", "/reports", "/users", "/logs"]) {
    await request(app)
      .get(base + path)
      .expect(401);
    await member.get(base + path).expect(403);
  }
  for (const path of [
    "/reports/" + facilityId + "/moderate",
    "/users/" + memberId + "/access",
  ]) {
    await request(app)
      .patch(base + path)
      .set("Origin", origin)
      .expect(401);
    await member
      .patch(base + path)
      .set("Origin", origin)
      .send({})
      .expect(403);
  }
  await admin.get(base + "/analytics?period=0").expect(400);
  await admin.get(base + "/reports?state=bad").expect(400);
  await admin.get(base + "/logs?page=-1").expect(400);
});
test("moderation changes visibility, scoring, geographic analytics and audit history atomically", async () => {
  await Promise.all([refresh(member), refresh(admin), refresh(visitor)]);
  const posted = await member
    .post(api + "/reports")
    .set("Origin", origin)
    .send({
      facilityId,
      location,
      submissionId: randomUUID(),
      observedAt: new Date().toISOString(),
      feature: "Ramp",
      condition: "Unavailable",
      description: "The gate across the ramp is locked.",
    })
    .expect(201);
  const item = reportResponse.parse(posted.body).data;
  const path = api + "/reports/" + item.id;
  const moderate = (body: object) =>
    admin
      .patch(base + "/reports/" + item.id + "/moderate")
      .set("Origin", origin)
      .send(body);
  const body = {
    state: "hidden",
    revision: 1,
    version: 0,
    reason: "Incorrect facility selected",
  };
  const search = async (state: string) =>
    adminReports.parse(
      (
        await admin
          .get(base + "/reports")
          .query({ state, q: label })
          .expect(200)
      ).body,
    ).data;
  const summary = async () =>
    analyticsResponse.parse(
      (await admin.get(base + "/analytics?period=7").expect(200)).body,
    ).data;
  const status = async () =>
    (await member.get(api + "/facilities/" + facilityId).expect(200)).body.data
      .status;
  expect(await search("pending")).toMatchObject([{ id: item.id, version: 0 }]);
  await visitor
    .post(path + "/verify")
    .set("Origin", origin)
    .send({ revision: 1 })
    .expect(201);
  expect((await summary()).locations).toContainEqual(
    expect.objectContaining({ id: facilityId, count: 1 }),
  );
  expect(await status()).toBe("blocked");
  await moderate({ ...body, reason: "" }).expect(400);
  await moderate({ ...body, revision: 2 }).expect(409);
  const race = await Promise.all([moderate(body), moderate(body)]);
  expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await status()).toBe("unknown");
  expect(
    (await member.get(api + "/facilities/" + facilityId).expect(200)).body.data
      .latestReport,
  ).toBeNull();
  expect((await summary()).locations.some((l) => l.id === facilityId)).toBe(
    false,
  );
  await request(app).get(path).expect(404);
  await visitor.get(path + "/verifications").expect(404);
  await visitor
    .post(path + "/dispute")
    .set("Origin", origin)
    .send({ revision: 1 })
    .expect(404);
  await member
    .patch(path)
    .set("Origin", origin)
    .send({ revision: 1, condition: "Accessible" })
    .expect(404);
  expect(
    (await member.get(api + "/users/me/contributions")).body.data.activity,
  ).toEqual([]);
  expect(
    (await visitor.get(api + "/users/me/contributions")).body.data.activity,
  ).toEqual([]);
  expect((await member.get(api + "/notifications")).body.data).toEqual([]);
  expect(
    (
      await member
        .get(api + "/reports/nearby")
        .query({ lng: -8.2, lat: 45.5, radius: 50 })
    ).body.data,
  ).toEqual([]);
  expect(await search("hidden")).toMatchObject([{ id: item.id, version: 1 }]);
  await moderate({
    ...body,
    state: "approved",
    version: 1,
    reason: "Location has been verified",
  }).expect(200);
  expect(await status()).toBe("blocked");
  expect((await member.get(api + "/notifications")).body.data).toHaveLength(1);
  expect(
    (await member.get(api + "/users/me/contributions")).body.data.impact
      .reputation,
  ).toBe(1);
  expect(await search("approved")).toHaveLength(1);
  await member
    .patch(path)
    .set("Origin", origin)
    .send({ revision: 1, condition: "Limited access" })
    .expect(200);
  expect(await search("pending")).toMatchObject([{ revision: 2, version: 3 }]);
  await moderate({
    ...body,
    version: 3,
    revision: 2,
    state: "approved",
    reason: "Review completed",
  }).expect(200);
  const logs = await admin
    .get(base + "/logs")
    .query({ q: item.id })
    .expect(200);
  expect(logs.body.data.map((r: { action: string }) => r.action)).toEqual([
    "report.approve",
    "report.restore",
    "report.hide",
  ]);
  expect(await History.countDocuments({ report: item.id })).toBe(2);
  expect(
    await adminLog(db).countDocuments({
      targetId: facilityId,
      action: "facility.create",
    }),
  ).toBe(1);
});
test("suspension revokes sessions, protects admins, and requires new login after reinstatement", async () => {
  await Promise.all([refresh(admin), refresh(member)]);
  const patch = (id: string, active: boolean) =>
    admin
      .patch(base + "/users/" + id + "/access")
      .set("Origin", origin)
      .send({ active, reason: "Member access review" });
  await patch(adminId, false).expect(403);
  await patch(memberId, false).expect(200);
  await patch(memberId, false).expect(409);
  await member.get(api + "/users/me").expect(401);
  const account = accounts[1]!;
  const login = () =>
    member
      .post(api + "/auth/login")
      .set("Origin", origin)
      .send({ email: account.email, password: account.password });
  await login().expect(401);
  const list = await admin
    .get(base + "/users")
    .query({ q: account.email })
    .expect(200);
  expect(list.body.data.users).toMatchObject([{ id: memberId, active: false }]);
  expect(list.body.data.users[0]).not.toHaveProperty("passwordHash");
  await patch(memberId, true).expect(200);
  await member
    .post(api + "/auth/refresh")
    .set("Origin", origin)
    .send({})
    .expect(401);
  await login().expect(200);
  expect(await adminLog(db).countDocuments({ targetId: memberId })).toBe(2);
});
