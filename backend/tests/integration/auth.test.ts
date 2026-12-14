import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import request from "supertest";
import { identity, directory, signedOut } from "@accessplus/shared";
import { createApp } from "../../src/app.ts";
import { authModels } from "../../src/models/auth.ts";
import { connectDatabase } from "../../src/config/database.ts";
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
const app = createApp(db, env);
const agent = request.agent(app);
const api = "/api/v1";
const credentials = {
  email: randomUUID() + "@example.org",
  password: randomUUID(),
};
const registration = { ...credentials, name: "Anita" };
const post = (action: string) =>
  agent.post(api + "/auth/" + action).set("Origin", env.CLIENT_URL);
const me = api + "/auth/me";
const admin = api + "/admin/users";
beforeAll(async () => {
  await Promise.all([User.init(), Session.init()]);
});
afterEach(async () => {
  const user = await User.findOne({ email: credentials.email });
  if (user) {
    await Session.deleteMany({ user: user._id });
    await user.deleteOne();
  }
});
afterAll(async () => {
  await db.close();
});
test("requires a signed-in account and validates registration and origin", async () => {
  await agent.get(me).expect(401);
  await agent.get(admin).expect(401);
  await agent
    .post(api + "/auth/login")
    .send({})
    .expect(403);
  await post("register")
    .send({ ...registration, name: " " })
    .expect(400);
  await post("register")
    .send({ ...registration, role: "admin" })
    .expect(400);
});
test("production sessions set secure cookies for the configured HTTPS origin", async () => {
  const origin = "https://accessplus.example";
  const production = createApp(db, {
    ...env,
    CLIENT_URL: origin,
    NODE_ENV: "production",
    LOCAL_PROXY: "1",
  });
  const response = await request(production)
    .post(api + "/auth/register")
    .set("Origin", origin)
    .send(registration)
    .expect(201);
  const cookies = response.headers["set-cookie"];
  expect(
    Array.isArray(cookies) &&
      cookies.length === 2 &&
      cookies.every((cookie) =>
        ["Secure", "HttpOnly", "SameSite=Strict", "Path=/api/v1"].every(
          (flag) => cookie.includes(flag),
        ),
      ),
  ).toBe(true);
  expect(response.headers["content-security-policy"]).toContain(
    "upgrade-insecure-requests",
  );
});
test("registers once, rotates the persisted session, and revokes on logout", async () => {
  const res = await post("register").send(registration).expect(201);
  const user = identity.parse(res.body).data;
  expect(user.role).toBe("user");
  expect(Object.keys(res.body.data).sort()).toEqual([
    "email",
    "id",
    "name",
    "role",
  ]);
  expect(res.body).toEqual(identity.parse(res.body));
  const flags = res.headers["set-cookie"];
  expect(
    Array.isArray(flags) &&
      flags.length === 2 &&
      flags.every(
        (v) => v.includes("HttpOnly") && v.includes("SameSite=Strict"),
      ),
  ).toBe(true);
  await post("register")
    .send({ ...registration, email: registration.email.toUpperCase() })
    .expect(409);
  await agent.get(me).expect(200);
  await agent.get(admin).expect(403);
  const session = await Session.findOne({ user: user.id })
    .select("+refreshHash")
    .orFail();
  await post("refresh").send({}).expect(200);
  const renewed = await Session.findById(session._id)
    .select("+refreshHash")
    .orFail();
  expect(renewed.rotations).toBe(1);
  expect(renewed.refreshHash !== session.refreshHash).toBe(true);
  expect(renewed.expiresAt).toEqual(session.expiresAt);
  await agent.get(api + "/users/me").expect(200);
  const result = await post("logout").expect(200);
  expect(signedOut.parse(result.body).data).toBeNull();
  expect((await Session.findById(session._id))?.revokedAt).toBeInstanceOf(Date);
  await agent.get(me).expect(401);
  await post("refresh").expect(401);
});
test("login and authorization follow the current database role and account status", async () => {
  await post("register").send(registration).expect(201);
  await post("logout").expect(200);
  await post("login")
    .send({ ...credentials, password: randomUUID() })
    .expect(401);
  await post("login").send(credentials).expect(200);
  const filter = { email: credentials.email };
  await agent.get(admin).expect(403);
  await User.updateOne(filter, { role: "admin" });
  const result = await agent.get(admin).expect(200);
  expect(result.body).toEqual(directory.parse(result.body));
  await agent.get(admin + "?page=0").expect(400);
  await User.updateOne(filter, { role: "user" });
  await agent.get(admin).expect(403);
  await User.updateOne(filter, { active: false });
  await agent.get(me).expect(401);
  await post("refresh").expect(401);
  await post("logout").expect(200);
});

test("private profile only accepts a display name and contributions start empty", async () => {
  const profile = api + "/users/me",
    history = profile + "/contributions";
  await request(app)
    .patch(profile)
    .set("Origin", env.CLIENT_URL)
    .send({ name: "Sam" })
    .expect(401);
  await request(app).get(history).expect(401);
  await post("register").send(registration).expect(201);
  const patch = () => agent.patch(profile).set("Origin", env.CLIENT_URL);
  for (const body of [
    { name: " " },
    { name: "x".repeat(81) },
    { name: "Sam", role: "admin" },
    { name: "Sam", email: "other@example.org" },
    { name: { $ne: null } },
  ])
    await patch().send(body).expect(400);
  await agent.patch(profile).send({ name: "Sam" }).expect(403);
  const updated = identity.parse(
    (await patch().send({ name: "  Sam Rao  " }).expect(200)).body,
  );
  expect(updated.data).toMatchObject({
    name: "Sam Rao",
    email: credentials.email,
    role: "user",
  });
  expect((await agent.get(profile).expect(200)).body.data).toEqual(
    updated.data,
  );
  for (const query of ["?filter=fake", "?page=-1", "?page=1.2", "?user=123"])
    await agent.get(history + query).expect(400);
  const empty = await agent.get(history).expect(200);
  expect(empty.body.data.activity).toEqual([]);
  expect(empty.body.data.impact).toMatchObject({
    reports: 0,
    checks: 0,
    resolved: 0,
    reputation: 0,
    places: 0,
  });
});
