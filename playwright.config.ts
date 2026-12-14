import { cloudTestSettings } from "./backend/tests/cloud.ts";
import { secrets } from "./backend/tests/settings.ts";
import { defineConfig } from "@playwright/test";
const baseURL = "http://localhost:15174";
const api = "http://localhost:15100/api/v1";
export default defineConfig({
  testDir: "./e2e",
  testIgnore: "**/release.spec.ts",
  use: { baseURL, channel: process.env.PW_CHANNEL ?? "chrome" },
  webServer: [
    {
      command: "node backend/src/server.ts",
      env: {
        ...secrets,
        ...(process.env.LIVE_CLOUDINARY === "1"
          ? cloudTestSettings()
          : {
              CLOUDINARY_CLOUD_NAME: "",
              CLOUDINARY_API_KEY: "",
              CLOUDINARY_API_SECRET: "",
            }),
        PORT: "15100",
        CLIENT_URL: baseURL,
        NODE_ENV: "test",
        MONGODB_URI:
          "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
      },
      url: api + "/health",
    },
    {
      command:
        "npm exec -w frontend -- vite build --outDir dist-e2e && npm exec -w frontend -- vite preview --outDir dist-e2e --port 15174 --strictPort",
      env: { VITE_API_BASE_URL: api },
      url: baseURL,
    },
  ],
});
