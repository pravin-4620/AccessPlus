import { randomUUID } from "node:crypto";
import { webRoutes } from "./middleware/web.ts";
import { adminRoutes } from "./routes/admin.ts";
import { userRoutes } from "./routes/users.ts";
import { notificationRoutes } from "./routes/notifications.ts";
import { reportRoutes } from "./routes/reports.ts";
import { facilityRoutes } from "./routes/facilities.ts";
import { authService } from "./services/auth/index.ts";
import { trustedOrigin, protect } from "./middleware/auth.ts";
import cookieParser from "cookie-parser";
import type { Env } from "./config/env.ts";
import { accountRoutes } from "./routes/auth.ts";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { Connection } from "mongoose";
import { ApiError, handleError } from "./middleware/errors.ts";
import { routes } from "./routes/index.ts";
export function createApp(db: Connection, env: Env) {
  const app = express();
  app.disable("x-powered-by");
  if (env.LOCAL_PROXY === "1") app.set("trust proxy", "loopback");
  app.use((_req, res, next) => {
    res.set("X-Request-Id", randomUUID());
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "img-src": ["'self'", "data:", "blob:", "https:"],
          "connect-src": [
            "'self'",
            new URL(env.CLIENT_URL).origin.replace(/^http/, "ws"),
          ],
          "upgrade-insecure-requests":
            env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  app.use(
    cors({
      origin: [env.CLIENT_URL],
      credentials: true,
      exposedHeaders: ["X-Request-Id"],
    }),
  );
  app.use(express.json({ limit: "64kb" }));
  const auth = authService(db, env);
  app.use(
    "/api/v1",
    routes(db),
    trustedOrigin(env.CLIENT_URL),
    cookieParser(),
    accountRoutes(auth, env),
    userRoutes(db, env.NODE_ENV === "production", protect(auth)),
    notificationRoutes(db, env.NODE_ENV === "production", protect(auth)),
    facilityRoutes(db, env, protect(auth)),
    reportRoutes(db, env, protect(auth)),
  );
  app.use(
    "/api/v1/admin",
    adminRoutes(db, env.NODE_ENV === "production", protect(auth)),
  );
  if (env.SERVE_WEB === "1") app.use(webRoutes());
  app.use((_req, _res, next) =>
    next(new ApiError(404, "NOT_FOUND", "Endpoint not found")),
  );
  app.use(handleError);
  return app;
}
