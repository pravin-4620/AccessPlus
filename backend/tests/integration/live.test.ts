import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { test, expect } from "vitest";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { livePath } from "@accessplus/shared";
import { connectDatabase } from "../../src/config/database.ts";
import { createApp } from "../../src/app.ts";
import { authModels } from "../../src/models/auth.ts";
import { verificationModels } from "../../src/models/verification.ts";
import { attachLive } from "../../src/sockets/live.ts";
import { secrets } from "../settings.ts";

test("live transport isolates rooms, ignores rollbacks and closes revoked sessions", async () => {
  const env = {
    ...secrets,
    NODE_ENV: "test" as const,
    CLIENT_URL: "http://localhost:15174",
    PORT: 15100,
    MONGODB_URI:
      "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  };
  const db = await connectDatabase(env.MONGODB_URI);
  const { User, Session } = authModels(db);
  const { Transition } = verificationModels(db);
  const server = createServer(createApp(db, env));
  const close = await attachLive(server, db, env);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test port");
  const port = address.port;
  const email = randomUUID() + "@example.org";
  const clients: Socket[] = [];
  function client(cookie = "", origin = env.CLIENT_URL) {
    const socket = io("http://127.0.0.1:" + port, {
      path: livePath,
      extraHeaders: { Origin: origin, Cookie: cookie },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
    });
    clients.push(socket);
    return socket;
  }
  function event(socket: Socket, name: string) {
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Missing " + name)),
        3500,
      );
      socket.once(name, (value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });
  }
  const facility = "111111111111111111111111",
    report = "222222222222222222222222";
  try {
    await event(client(), "connect_error");
    await event(client("", "http://localhost:9999"), "connect_error");
    const account = await request(server)
      .post("/api/v1/auth/register")
      .set("Origin", env.CLIENT_URL)
      .send({ email, password: randomUUID(), name: "Live visitor" })
      .expect(201);
    const fields: unknown = account.headers["set-cookie"];
    if (!Array.isArray(fields)) throw new Error("Missing sign-in cookies");
    const cookies = fields.map((part) => part.split(";")[0]).join("; ");
    const a = client(cookies),
      b = client(cookies);
    await Promise.all([event(a, "connect"), event(b, "connect")]);
    a.emit("watch", { type: "facility", id: facility });
    b.emit("watch", { type: "facility", id: "333333333333333333333333" });
    await Promise.all([event(a, "watch:ready"), event(b, "watch:ready")]);
    const deliveries: string[] = [];
    for (const s of [a, b])
      s.on("report:created", () => deliveries.push(s === a ? "a" : "b"));
    const input = {
      facility,
      report,
      demo: true,
      before: "unknown" as const,
      after: "blocked" as const,
      cause: "created",
    };
    await expect(
      db.transaction(async (session) => {
        await new Transition(input).save({ session });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    const changed = event(a, "facility:status-updated");
    const saved = await Transition.create(input);
    expect(await changed).toEqual({
      id: String(saved._id),
      reportId: report,
      facilityId: facility,
    });
    await wait(80);
    expect(deliveries).toEqual(["a"]);
    for (const [cause, resolved, name] of [
      ["edited", false, "report:edited"],
      ["verify", false, "report:verified"],
      ["dispute", false, "report:disputed"],
      ["resolve", false, "report:clearance"],
      ["resolve", true, "report:resolved"],
    ] as const) {
      const received = event(a, name);
      const transition = await Transition.create({ ...input, cause, resolved });
      expect(await received).toEqual({
        id: String(transition._id),
        reportId: report,
        facilityId: facility,
      });
    }
    const ended = event(a, "disconnect");
    await request(server)
      .post("/api/v1/auth/logout")
      .set("Origin", env.CLIENT_URL)
      .set("Cookie", cookies)
      .send({})
      .expect(200);
    expect(await ended).toBe("io server disconnect");
  } finally {
    clients.forEach((c) => c.disconnect());
    await close();
    await Transition.deleteMany({ facility, report });
    const user = await User.findOne({ email });
    if (user) {
      await Session.deleteMany({ user: user._id });
      await user.deleteOne();
    }
    await db.close();
  }
}, 20000);
