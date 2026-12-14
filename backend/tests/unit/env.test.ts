import { secrets } from "../settings.ts";
import { expect, test } from "vitest";
import { readEnv } from "../../src/config/env.js";
const env = {
  ...secrets,
  PORT: "5100",
  CLIENT_URL: "http://localhost:5174",
  MONGODB_URI: "mongodb://localhost:27018/dev",
};
test("parses a valid configuration", () =>
  expect(readEnv(env).PORT).toBe(5100));
test.each([
  { JWT_ACCESS_SECRET: "" },
  { JWT_REFRESH_SECRET: secrets.JWT_ACCESS_SECRET },
  { NODE_ENV: "production" },
  { PORT: "65536" },
  { SERVE_WEB: "yes" },
  { LOCAL_PROXY: "true" },
  { CLOUDINARY_API_KEY: "partial" },
  { CLIENT_URL: "https://example.com/path" },
  { MONGODB_URI: "bad" },
])("rejects malformed settings", (invalid) => {
  expect(() => readEnv({ ...env, ...invalid })).toThrow(
    "Invalid configuration",
  );
});
