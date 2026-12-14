import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { Env } from "../../config/env.ts";

const claims = z.object({
  sid: z.uuid(),
  sub: z.string().regex(/^[a-f0-9]{24}$/),
  exp: z.number(),
});
type Purpose = "access" | "refresh";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const sessionSeconds = 30 * 24 * 60 * 60;
export function tokenService(env: Env) {
  const accessSeconds = env.NODE_ENV === "test" ? 4 : 900;
  const issuer = "accessplus-" + env.NODE_ENV;
  function key(kind: Purpose) {
    return kind === "access" ? env.JWT_ACCESS_SECRET : env.JWT_REFRESH_SECRET;
  }
  function issue(sub: string, sid: string, end: number) {
    const now = Math.floor(Date.now() / 1000);
    function sign(kind: Purpose, exp: number) {
      return jwt.sign({ sub, sid, exp }, key(kind), {
        algorithm: "HS256",
        issuer,
        audience: kind,
        jwtid: randomUUID(),
      });
    }
    const accessEnd = Math.min(now + accessSeconds, end);
    return {
      access: sign("access", accessEnd),
      refresh: sign("refresh", end),
      accessEnd,
      end,
    };
  }
  function read(kind: Purpose, value: unknown) {
    if (typeof value !== "string") return null;
    try {
      return claims.parse(
        jwt.verify(value, key(kind), {
          algorithms: ["HS256"],
          issuer,
          audience: kind,
        }),
      );
    } catch {
      return null;
    }
  }
  return { issue, read };
}
export type Tokens = ReturnType<ReturnType<typeof tokenService>["issue"]>;
