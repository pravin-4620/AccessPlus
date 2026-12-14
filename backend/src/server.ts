import { adminLog } from "./models/admin.ts";
import { createServer } from "node:http";
import { attachLive } from "./sockets/live.ts";
import { notificationModel } from "./models/notification.ts";
import { verificationModels } from "./models/verification.ts";
import { verificationService } from "./services/verification.ts";
import { reportModels } from "./models/report.ts";
import { facilityModel } from "./models/facility.ts";
import { authModels } from "./models/auth.ts";
import { config } from "dotenv";
import { readEnv } from "./config/env.ts";
import { connectDatabase } from "./config/database.ts";
import { createApp } from "./app.ts";
import { checkDatabase } from "./services/readiness.ts";
config({ quiet: true });
const env = readEnv(process.env);
const db = await connectDatabase(env.MONGODB_URI);
try {
  await checkDatabase(db);
  await adminLog(db).init();
  await notificationModel(db).init();
  await facilityModel(db).init();
  await Promise.all(
    Object.values(reportModels(db)).map((model) => model.init()),
  );
  await Promise.all(Object.values(authModels(db)).map((model) => model.init()));
  await Promise.all(
    Object.values(verificationModels(db)).map((model) => model.init()),
  );
  const engine = verificationService(db, env.NODE_ENV === "production");
  await engine.refresh(true);
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await engine.refresh();
    } catch {
      console.error("Accessibility refresh failed");
    } finally {
      busy = false;
    }
  }, 15000);
  timer.unref();
  const app = createApp(db, env);
  const server = createServer(app);
  const closeLive = await attachLive(server, db, env);
  server.listen(
    env.PORT,
    env.LOCAL_PROXY === "1"
      ? "127.0.0.1"
      : env.NODE_ENV === "production"
        ? "0.0.0.0"
        : "localhost",
    () => {
      console.log("AccessPlus API ready on port " + env.PORT);
    },
  );
  server.on("error", async () => {
    console.error("API failed to listen on port " + env.PORT);
    process.exitCode = 1;
    clearInterval(timer);
    await closeLive();
    await db.close();
  });
  function shutdown() {
    clearInterval(timer);
    void closeLive().finally(() => db.close());
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (error) {
  await db.close();
  throw error;
}
