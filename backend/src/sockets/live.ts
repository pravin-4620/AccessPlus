import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { parse } from "cookie";
import type { Connection } from "mongoose";
import {
  livePath,
  liveScope,
  type LiveScope,
  type liveEvents,
} from "@accessplus/shared";
import type { Env } from "../config/env.ts";
import { authService } from "../services/auth/index.ts";
import { tokenService } from "../services/auth/tokens.ts";
import { authModels } from "../models/auth.ts";
import { watchCommits } from "./watch.ts";

type EventName = (typeof liveEvents)[number];
const room = (s: LiveScope) => ("id" in s ? s.type + ":" + s.id : s.type);
export async function attachLive(server: HttpServer, db: Connection, env: Env) {
  const io = new Server(server, {
    path: livePath,
    cors: { origin: env.CLIENT_URL, credentials: true },
    allowRequest: (req, done) =>
      done(null, req.headers.origin === env.CLIENT_URL),
    maxHttpBufferSize: 4096,
    connectTimeout: 10000,
  });
  const auth = authService(db, env),
    tokens = tokenService(env),
    { Session, User } = authModels(db);
  io.use(async (socket, next) => {
    try {
      const access = parse(socket.handshake.headers.cookie ?? "").ap_access;
      const claims = tokens.read("access", access);
      if (!claims) return next(new Error("Sign in required"));
      const account = await auth.authenticate(access, false);
      socket.data.user = account.id;
      socket.data.sid = claims.sid;
      next();
    } catch {
      next(new Error("Sign in required"));
    }
  });
  io.on("connection", (socket) => {
    const { user, sid } = socket.data;
    void socket.join(["user:" + user, "session:" + sid]);
    let scope: string | undefined;
    let windowStart = Date.now(),
      count = 0;
    socket.on("watch", (input: unknown) => {
      if (Date.now() - windowStart > 10000) {
        windowStart = Date.now();
        count = 0;
      }
      const selection = liveScope.safeParse(input);
      if (++count > 60 || !selection.success) {
        socket.disconnect(true);
        return;
      }
      if (scope) void socket.leave(scope);
      scope = room(selection.data);
      void socket.join(scope);
      socket.emit("watch:ready", selection.data);
    });
    // Access JWT authenticates the handshake. The connection follows the server session thereafter.
    async function validate() {
      try {
        if (
          !(await User.exists({ _id: user, active: true })) ||
          !(await Session.exists({
            _id: sid,
            user,
            revokedAt: null,
            expiresAt: { $gt: new Date() },
          }))
        )
          socket.disconnect(true);
      } catch {
        socket.disconnect(true);
      }
    }
    const timer = setInterval(() => void validate(), 30000);
    socket.once("disconnect", () => clearInterval(timer));
    void validate();
  });
  const stop = await watchCommits(db, env.NODE_ENV === "production", {
    report(change) {
      const { id, facilityId, reportId, cause, resolved } = change;
      const hint = { id, facilityId, reportId };
      const recipients = io.to("facility:" + facilityId).to("feed");
      const targets = reportId
        ? recipients.to("report:" + reportId)
        : recipients;
      const names: Record<string, EventName> = {
        created: "report:created",
        edited: "report:edited",
        verify: "report:verified",
        dispute: "report:disputed",
        resolve: resolved ? "report:resolved" : "report:clearance",
      };
      if (reportId && names[cause]) targets.emit(names[cause], hint);
      targets.emit("facility:status-updated", hint);
    },
    notification(user, id, read) {
      io.to("user:" + user).emit(
        read ? "notification:read" : "notification:new",
        { id },
      );
    },
    refreshInbox(user) {
      io.to("user:" + user).emit("sync:required");
    },
    revoke(key) {
      io.in(key).disconnectSockets(true);
    },
    recover() {
      io.emit("sync:required");
    },
  });
  return async () => {
    await stop();
    await io.close();
  };
}
