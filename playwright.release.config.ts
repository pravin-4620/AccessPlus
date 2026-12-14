import { defineConfig } from "@playwright/test";
import { secrets } from "./backend/tests/settings.ts";

const baseURL = "http://localhost:15180";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/release.spec.ts",
  use: { baseURL, channel: process.env.PW_CHANNEL ?? "chrome" },
  webServer: {
    command: "node backend/dist/server.js",
    env: {
      ...secrets,
      NODE_ENV: "test",
      SERVE_WEB: "1",
      PORT: "15180",
      CLIENT_URL: baseURL,
      MONGODB_URI:
        "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
    },
    url: baseURL + "/api/v1/health",
    gracefulShutdown: { signal: "SIGTERM", timeout: 8000 },
  },
});
