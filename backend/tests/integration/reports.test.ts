import { userService } from "../../src/services/users.ts";
import { facilityModel } from "../../src/models/facility.ts";
import { verificationService } from "../../src/services/verification.ts";
import { verificationModels } from "../../src/models/verification.ts";
import { preserveDemo } from "../restore.ts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, test, expect, vi } from "vitest";
import request from "supertest";
import sharp from "sharp";
import {
  maxPhotoBytes,
  reportResponse,
  reportsResponse,
} from "@accessplus/shared";
import { createApp } from "../../src/app.ts";
import { authModels } from "../../src/models/auth.ts";
import { reportModels } from "../../src/models/report.ts";
import { connectDatabase } from "../../src/config/database.ts";
import { seedExamples } from "../../src/scripts/sampleFacilities.ts";
import * as storage from "../../src/services/evidence.ts";
import { reportService } from "../../src/services/reports.ts";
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
const { User, Session } = authModels(db);
const { Report, History } = reportModels(db);
const app = createApp(db, env);
const owner = request.agent(app),
  other = request.agent(app);
const path = "/api/v1/reports";
const origin = env.CLIENT_URL;
const mail = () => randomUUID() + "@example.org";
const accounts = [
  { agent: owner, email: mail() },
  { agent: other, email: mail() },
];
const observation = () => ({
  facilityId: "aa0400000000000000000000",
  location: { type: "Point" as const, coordinates: [80.2578, 13.0711] },
  submissionId: randomUUID(),
  feature: "Ramp",
  condition: "Limited access",
  description: "A delivery cart partly obstructs the ramp.",
  observedAt: new Date().toISOString(),
});
const post = () => owner.post(path).set("Origin", origin);
let restore: Awaited<ReturnType<typeof preserveDemo>>;
beforeAll(async () => {
  await seedExamples(db);
  restore = await preserveDemo(db);
  await Promise.all([Report.init(), History.init()]);
  for (const { agent, email } of accounts)
    await agent
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Reporter", password: randomUUID(), email })
      .expect(201);
});
afterAll(async () => {
  const users = await User.find({
    email: { $in: accounts.map((a) => a.email) },
  });
  const filter = { $in: users.map((u) => u._id) };
  await restore(filter.$in);
  await History.deleteMany({ actor: filter });
  await Report.deleteMany({ author: filter });
  await Session.deleteMany({ user: filter });
  await User.deleteMany({ _id: filter });
  await db.close();
});
test("persists a report and history, prevents duplicates and supports nearby and scoped feeds", async () => {
  const body = observation();
  const item = reportResponse.parse(
    (await post().send(body).expect(201)).body,
  ).data;
  expect(item.demo).toBe(true);
  expect(item.reporterName).toBe("Reporter");
  await post()
    .send({ ...observation(), reporterName: "Impersonator" })
    .expect(400);
  const preview = {
    id: item.id,
    reporterName: "Reporter",
    description: body.description,
    clear: 0,
  };
  const places = "/api/v1/facilities";
  const detail = await request(app)
    .get(places + "/" + item.facilityId)
    .expect(200);
  expect(detail.body.data.latestReport).toMatchObject(preview);
  const around = await request(app)
    .get(places + "/nearby")
    .query({ lat: 13.0711, lng: 80.2578, radius: 100 })
    .expect(200);
  expect(around.body.data).toContainEqual(
    expect.objectContaining({
      id: item.facilityId,
      latestReport: expect.objectContaining(preview),
    }),
  );
  expect(around.text).not.toContain(accounts[0]!.email);
  expect(item.revision).toBe(1);
  await post().send(body).expect(409);
  expect(await Report.countDocuments({ submissionId: body.submissionId })).toBe(
    1,
  );
  expect(await History.countDocuments({ report: item.id })).toBe(1);
  const publicRead = await request(app)
    .get(path + "/" + item.id)
    .expect(200);
  expect(publicRead.body.data).toEqual(item);
  await expect(
    reportService(db, { ...env, NODE_ENV: "production" }).detail(item.id),
  ).rejects.toMatchObject({ status: 404 });
  const nearby = reportsResponse.parse(
    (
      await owner
        .get(path + "/nearby")
        .query({ lat: 13.0711, lng: 80.2578, radius: 25, feature: "Ramp" })
        .expect(200)
    ).body,
  );
  expect(nearby.data.find((r) => r.id === item.id)?.distance).toBeCloseTo(0);
  const remote = await owner
    .get(path + "/nearby")
    .query({ lat: 50, lng: 10, radius: 25 })
    .expect(200);
  expect(remote.body.data).toHaveLength(0);
  const mine = await owner.get("/api/v1/users/me/reports").expect(200);
  expect(mine.body.data).toContainEqual(item);
  expect((await other.get("/api/v1/users/me/reports")).body.data).toHaveLength(
    0,
  );
});
test("only author can edit, prior revisions are retained and stale updates conflict", async () => {
  const item = reportResponse.parse(
    (await post().send(observation()).expect(201)).body,
  ).data;
  const update = {
    revision: 1,
    description: "The left ramp is blocked by a delivery cart.",
    condition: "Unavailable",
  };
  const url = path + "/" + item.id;
  await request(app).patch(url).set("Origin", origin).send(update).expect(401);
  await other.patch(url).set("Origin", origin).send(update).expect(403);
  await owner
    .patch(url)
    .set("Origin", origin)
    .send({ ...update, authorId: item.authorId })
    .expect(400);
  const results = await Promise.all(
    [1, 2].map(() => owner.patch(url).set("Origin", origin).send(update)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const history = await History.find({ report: item.id }).sort({ revision: 1 });
  expect(history.map((h) => h.snapshot.description)).toEqual([
    item.description,
    update.description,
  ]);
  expect((await owner.get(url)).body.data.revision).toBe(2);
});
test("requires a real facility, confirmed coordinates and a valid observation", async () => {
  const input = observation();
  await request(app).post(path).set("Origin", origin).send(input).expect(401);
  await post()
    .send({ ...input, description: " " })
    .expect(400);
  await post()
    .send({
      ...input,
      observedAt: new Date(Date.now() + 86400000).toISOString(),
    })
    .expect(400);
  await post()
    .send({ ...input, facilityId: "ffffffffffffffffffffffff" })
    .expect(404);
  await post()
    .send({
      ...input,
      location: { type: "Point" as const, coordinates: [80, 13] },
    })
    .expect(409);
  await owner.get(path + "/nearby?lat=91&lng=1").expect(400);
  expect(await Report.exists({ submissionId: input.submissionId })).toBeNull();
});
test("multipart uploads reject invalid evidence and fail explicitly without a provider", async () => {
  const body = observation();
  const send = (data: Buffer) =>
    post()
      .field("report", JSON.stringify(body))
      .attach("photo", data, "photo.png");
  await send(Buffer.from("invalid")).expect(415);
  await send(Buffer.alloc(maxPhotoBytes + 1)).expect(413);
  const photo = await sharp({
    create: { width: 40, height: 40, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await send(photo).expect(503);
  expect(await Report.exists({ submissionId: body.submissionId })).toBeNull();
});

test("photo edits enforce ownership and retire only superseded assets (isolated storage)", async () => {
  const upload = vi.fn(async (file: Express.Multer.File) => {
    await storage.preparePhoto(file);
    const publicId = randomUUID();
    return { publicId, url: "https://example.org/" + publicId };
  });
  const discard = vi
    .fn<(photo: storage.Photo) => Promise<void>>()
    .mockResolvedValue(undefined);
  const provider = vi
    .spyOn(storage, "evidence")
    .mockReturnValue({ upload, discard });
  try {
    const testApp = createApp(db, env);
    const author = request.agent(testApp);
    const email = mail();
    accounts.push({ agent: author, email });
    await author
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Photo author", email, password: randomUUID() })
      .expect(201);
    const image = await sharp({
      create: { width: 40, height: 30, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const created = await author
      .post(path)
      .set("Origin", origin)
      .field("report", JSON.stringify(observation()))
      .attach("photo", image, "original.png")
      .expect(201);
    const item = reportResponse.parse(created.body).data;
    const url = path + "/" + item.id;
    const replace = (agent: typeof author) =>
      agent
        .patch(url)
        .set("Origin", origin)
        .field("report", JSON.stringify({ revision: 1 }))
        .attach("photo", image, "replacement.png");
    await replace(other).expect(403);
    await other
      .patch(url)
      .set("Origin", origin)
      .send({ revision: 1, removePhoto: true })
      .expect(403);
    expect(discard).not.toHaveBeenCalled();
    const edited = reportResponse.parse(
      (await replace(author).expect(200)).body,
    ).data;
    expect(edited.photoUrl).not.toBe(item.photoUrl);
    expect((await Report.findById(item.id).orFail()).photo?.url).toBe(
      edited.photoUrl,
    );
    await replace(author).expect(409);
    expect(upload).toHaveBeenCalledTimes(2);
    expect(discard.mock.calls.map(([photo]) => photo.url)).toEqual([
      item.photoUrl,
    ]);
    await author
      .patch(url)
      .set("Origin", origin)
      .send({ revision: 2, removePhoto: true })
      .expect(200);
    expect(discard.mock.calls.map(([photo]) => photo.url)).toEqual([
      item.photoUrl,
      edited.photoUrl,
    ]);
    expect((await Report.findById(item.id).orFail()).photo).toBeNull();
    expect(await History.countDocuments({ report: item.id })).toBe(3);
  } finally {
    provider.mockRestore();
  }
});

test("checks are independent, revision-bound, race safe and auditable", async () => {
  const { Verification, Transition } = verificationModels(db);
  await Verification.init();
  const item = reportResponse.parse(
    (
      await post()
        .send({ ...observation(), condition: "Accessible" })
        .expect(201)
    ).body,
  ).data;
  const url = path + "/" + item.id;
  const vote = (agent: typeof owner, kind: string, revision = 1) =>
    agent
      .post(url + "/" + kind)
      .set("Origin", origin)
      .send({ revision });
  await request(app)
    .post(url + "/verify")
    .set("Origin", origin)
    .send({ revision: 1 })
    .expect(401);
  await vote(owner, "verify").expect(403);
  await vote(other, "resolve").expect(400);
  await vote(other, "dispute", 0).expect(400);
  const checks = await Promise.all([
    vote(other, "verify"),
    vote(other, "verify"),
  ]);
  expect(checks.map((r) => r.status).sort()).toEqual([201, 409]);
  expect((await owner.get(url)).body.data.assessment.status).toBe("verified");
  const contributions = "/api/v1/users/me/contributions";
  expect(
    (await owner.get(contributions).expect(200)).body.data.impact.reputation,
  ).toBe(1);
  const prod = await userService(db, true).contributions(item.authorId, {
    filter: "all",
    page: 1,
  });
  expect(prod.data.activity).toHaveLength(0);
  expect(prod.data.impact.reputation).toBe(0);
  await owner
    .patch(url)
    .set("Origin", origin)
    .send({ revision: 1, condition: "Unavailable" })
    .expect(200);
  await vote(other, "verify").expect(409);
  await vote(other, "dispute", 2).expect(201);
  const log = await owner.get(url + "/verifications").expect(200);
  expect(log.body.data.assessment).toMatchObject({
    status: "disputed",
    confirmations: 0,
    disputes: 1,
  });
  expect(log.body.data.total).toBe(2);
  expect(log.body.data.events[0]).not.toHaveProperty("user");
  expect(log.body.data.checked).toBe(false);
  const personal = "/api/v1/users/me/reports/" + item.id + "/verifications";
  await request(app).get(personal).expect(401);
  expect(
    (await other.get(personal + "?page=2").expect(200)).body.data.checked,
  ).toBe(true);
  expect((await owner.get(personal).expect(200)).body.data.checked).toBe(false);
  expect(await Transition.countDocuments({ report: item.id })).toBe(4);
  const inbox = "/api/v1/notifications";
  await request(app).get(inbox).expect(401);
  await owner.get(inbox + "?page=0").expect(400);
  const messages = (await owner.get(inbox).expect(200)).body;
  expect(messages.meta.unread).toBe(2);
  expect(messages.data.map((m: { kind: string }) => m.kind)).toEqual([
    "disputed",
    "verified",
  ]);
  expect((await other.get(inbox)).body.data).toEqual([]);
  const read = inbox + "/" + messages.data[0].id + "/read";
  await other.patch(read).set("Origin", origin).send({}).expect(404);
  await owner
    .patch(read)
    .set("Origin", origin)
    .send({ read: false })
    .expect(400);
  for (let i = 0; i < 2; i++)
    await owner.patch(read).set("Origin", origin).send({}).expect(200);
  expect((await owner.get(inbox)).body.meta.unread).toBe(1);
  await owner
    .patch(url)
    .set("Origin", origin)
    .send({ revision: 2, description: "A bollard is obstructing ramp access." })
    .expect(200);
  const visitor = request.agent(app),
    email = mail();
  accounts.push({ agent: visitor, email });
  await visitor
    .post("/api/v1/auth/register")
    .set("Origin", origin)
    .send({ name: "Another visitor", email, password: randomUUID() })
    .expect(201);
  const confirmed = await vote(other, "verify", 3).expect(201);
  expect(confirmed.body.data.canClear).toBe(true);
  const pending = await vote(other, "resolve", 3).expect(201);
  expect(pending.body.data.assessment).toMatchObject({
    clear: 1,
    resolved: false,
  });
  expect(pending.body.data.canClear).toBe(false);
  expect(pending.body.data.assessment.confirmations).toBe(0);
  await vote(other, "resolve", 3).expect(409);
  const final = await vote(visitor, "resolve", 3).expect(201);
  expect(final.body.data.assessment.resolved).toBe(true);
  const closed = await owner
    .get(contributions + "?filter=resolved")
    .expect(200);
  expect(closed.body.data.activity).toMatchObject([
    { kind: "resolved", reportId: item.id, revision: 3 },
  ]);
  expect(closed.body.data.impact).toMatchObject({
    resolved: 1,
    reputation: 0,
    checks: 0,
  });
  const checked = await other.get(contributions + "?filter=checks").expect(200);
  expect(checked.body.data.impact).toMatchObject({
    reports: 0,
    checks: 4,
    confirmations: 2,
    disputes: 1,
    clearances: 1,
    resolved: 0,
    places: 1,
  });
  expect(checked.body.data.activity).toMatchObject([
    { kind: "resolve", revision: 3 },
    { kind: "verify", revision: 3 },
    { kind: "dispute", revision: 2 },
    { kind: "verify", revision: 1, condition: "Accessible" },
  ]);
  expect(
    (await other.get(contributions + "?filter=resolved")).body.data.activity,
  ).toEqual([]);
  expect(
    (await owner.get(inbox)).body.data
      .slice(0, 2)
      .map((m: { kind: string }) => m.kind),
  ).toEqual(["resolved", "clearance"]);
  await owner
    .patch(url)
    .set("Origin", origin)
    .send({ revision: 3, condition: "Accessible" })
    .expect(409);
  await vote(other, "verify", 3).expect(409);
  expect((await Report.findById(item.id).orFail()).resolvedAt).toBeInstanceOf(
    Date,
  );
});

test("refresh expires observations, updates discovery filters and preserves a transition", async () => {
  const Facility = facilityModel(db);
  const place = await Facility.create({
    name: "Decay test " + randomUUID(),
    category: "Library",
    address: "Test avenue",
    demo: true,
    location: observation().location,
  });
  const { Transition } = verificationModels(db);
  try {
    const item = reportResponse.parse(
      (
        await post()
          .send({ ...observation(), facilityId: String(place._id) })
          .expect(201)
      ).body,
    ).data;
    expect((await Facility.findById(place._id).orFail()).status).toBe(
      "partial",
    );
    await Report.updateOne(
      { _id: item.id },
      { $set: { observedAt: new Date(Date.now() - 97 * 3600000) } },
    );
    await Facility.updateOne(
      { _id: place._id },
      { $set: { reviewAt: new Date(0) } },
    );
    await verificationService(db, false).refresh();
    const places = await owner
      .get("/api/v1/facilities")
      .query({ q: place.name, status: "stale" })
      .expect(200);
    expect(places.body.data[0]).toMatchObject({
      id: String(place._id),
      status: "stale",
      confidence: 0,
    });
    expect(
      await Transition.exists({
        facility: place._id,
        before: "partial",
        after: "stale",
        cause: "decay",
      }),
    ).toBeTruthy();
    expect(
      (await owner.get(path + "/" + item.id)).body.data.assessment.status,
    ).toBe("stale");
  } finally {
    await Transition.deleteMany({ facility: place._id });
    await place.deleteOne();
  }
});

test("history pages count a report once across revisions and exclude other accounts", async () => {
  const agent = request.agent(createApp(db, env)),
    email = mail();
  accounts.push({ agent, email });
  await agent
    .post("/api/v1/auth/register")
    .set("Origin", origin)
    .send({ email, name: "Contributor", password: randomUUID() })
    .expect(201);
  const item = reportResponse.parse(
    (
      await agent
        .post(path)
        .set("Origin", origin)
        .send(observation())
        .expect(201)
    ).body,
  ).data;
  for (let revision = 1; revision <= 10; revision++)
    await agent
      .patch(path + "/" + item.id)
      .set("Origin", origin)
      .send({
        revision,
        description: "The route was inspected at gate " + revision,
      })
      .expect(200);
  const endpoint = "/api/v1/users/me/contributions";
  const first = await agent.get(endpoint).expect(200),
    second = await agent.get(endpoint + "?page=2").expect(200);
  expect(first.body.meta).toMatchObject({ page: 1, total: 11, totalPages: 2 });
  expect(first.body.data.impact).toMatchObject({
    reports: 1,
    edits: 10,
    checks: 0,
    places: 1,
  });
  expect(first.body.data.activity).toHaveLength(10);
  expect(second.body.data.activity).toMatchObject([
    { reportId: item.id, revision: 1, kind: "created" },
  ]);
});

test("profile points and evidence snapshots share the ten-report cap", async () => {
  const isolated = createApp(db, env);
  async function newMember() {
    const agent = request.agent(isolated),
      email = mail();
    accounts.push({ agent, email });
    await agent
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ email, name: "Profile visitor", password: randomUUID() })
      .expect(201);
    return agent;
  }
  const writer = await newMember(),
    checker = await newMember();
  const ids: string[] = [];
  for (let i = 0; i < 11; i++) {
    const created = await writer
      .post(path)
      .set("Origin", origin)
      .send(observation())
      .expect(201);
    const id = reportResponse.parse(created.body).data.id;
    ids.push(id);
    await checker
      .post(path + "/" + id + "/verify")
      .set("Origin", origin)
      .send({ revision: 1 })
      .expect(201);
  }
  const impact = async () =>
    (await writer.get("/api/v1/users/me/contributions").expect(200)).body.data
      .impact;
  expect(await impact()).toMatchObject({
    reports: 11,
    places: 1,
    reputation: 10,
  });
  expect((await Report.findById(ids[10]).orFail()).reputation).toBe(1);
  const challenger = await newMember();
  for (const id of ids.slice(0, 2)) {
    await challenger
      .post(path + "/" + id + "/dispute")
      .set("Origin", origin)
      .send({ revision: 1 })
      .expect(201);
  }
  expect(await impact()).toMatchObject({ reputation: 9 });
  expect((await Report.findById(ids[10]).orFail()).reputation).toBe(1);
}, 15000);
