import { secrets } from "../settings.ts";
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, test, expect } from "vitest";
import request from "supertest";
import mongoose, { type Connection } from "mongoose";
import { health, failure } from "@accessplus/shared";
import { createApp } from "../../src/app.ts";
import { connectDatabase } from "../../src/config/database.ts";
const origin = "http://localhost:5174";
const env = {
  ...secrets,
  CLIENT_URL: origin,
  NODE_ENV: "test" as const,
  PORT: 5100,
  MONGODB_URI: "mongodb://127.0.0.1:27018/accessplus_test",
};
const path = "/api/v1/health";
let connection: Connection;
let app: ReturnType<typeof createApp>;
beforeAll(async () => {
  connection = await connectDatabase(
    "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  );
  app = createApp(connection, env);
});
afterAll(async () => {
  await connection?.close();
});
test("health checks the primary and permits the configured origin", async () => {
  const result = await request(app)
    .get(path)
    .set("Origin", origin)
    .expect(200)
    .expect("Access-Control-Allow-Origin", origin)
    .expect("Cache-Control", "no-store");
  expect(health.parse(result.body).data.database).toBe("connected");
});
test("API failures are not cached and carry independent support IDs", async () => {
  const a = await request(app)
    .post(path)
    .type("json")
    .send("invalid")
    .expect(400)
    .expect("Cache-Control", "no-store");
  const b = await request(app).get("/api/v1/missing").expect(404);
  expect(a.headers["x-request-id"]).toMatch(/^[a-f0-9-]{36}$/);
  expect(b.headers["x-request-id"]).not.toBe(a.headers["x-request-id"]);
});
test("other origins receive no CORS grant", async () => {
  const response = await request(app)
    .get(path)
    .set("Origin", "https://other.example");
  expect(response.headers["access-control-allow-origin"]).toBeUndefined();
});
test("structured missing route", async () => {
  const response = await request(app).get("/missing").expect(404);
  expect(failure.parse(response.body).errors[0]?.code).toBe("NOT_FOUND");
});
test("malformed JSON does not leak input", async () => {
  const response = await request(app)
    .post(path)
    .type("json")
    .send("bad input")
    .expect(400);
  expect(failure.parse(response.body).errors[0]?.code).toBe("INVALID_JSON");
  expect(response.text).not.toContain("bad input");
});
test("rejects oversized bodies", async () => {
  await request(app)
    .post(path)
    .send({ value: "x".repeat(65536) })
    .expect(413);
});
test("disconnected database yields structured 503", async () => {
  const offline = mongoose.createConnection();
  try {
    const result = await request(createApp(offline, env)).get(path).expect(503);
    expect(failure.parse(result.body).errors[0]?.code).toBe(
      "DATABASE_UNAVAILABLE",
    );
  } finally {
    await offline.destroy();
  }
});
test("real replica set commits and rolls back writes", async () => {
  const collection = await connection.db!.createCollection(
    "probe_" + randomUUID(),
  );
  try {
    await connection.transaction(async (session) => {
      await collection.insertOne({ value: 1 }, { session });
    });
    await expect(
      connection.transaction(async (session) => {
        await collection.insertOne({ value: 2 }, { session });
        throw new Error("roll back");
      }),
    ).rejects.toThrow("roll back");
    expect(await collection.distinct("value")).toEqual([1]);
  } finally {
    await collection.drop();
  }
});
