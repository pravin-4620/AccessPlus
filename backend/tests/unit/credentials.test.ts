import { test, expect } from "vitest";
import { registerInput } from "@accessplus/shared";
const form = {
  name: "  Jo ",
  email: " Jo@Example.org ",
  password: "a long passphrase",
};
test("normalizes user identity without altering passwords", () => {
  expect(registerInput.parse(form)).toEqual({
    ...form,
    name: "Jo",
    email: "jo@example.org",
  });
});
test.each([
  { name: " " },
  { password: "short" },
  { password: "界".repeat(25) },
  { email: "invalid" },
  { role: "admin" },
])("rejects invalid registrations", (fields) => {
  expect(registerInput.safeParse({ ...form, ...fields }).success).toBe(false);
});
