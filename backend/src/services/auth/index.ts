import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import type { Connection } from "mongoose";
import { account, type Login, type Registration } from "@accessplus/shared";
import type { Env } from "../../config/env.ts";
import { ApiError } from "../../middleware/errors.ts";
import { authModels } from "../../models/auth.ts";
import { digest, sessionSeconds, tokenService } from "./tokens.ts";

const unauthorized = () =>
  new ApiError(401, "SIGN_IN_REQUIRED", "Please sign in to continue.");
const unavailable = new ApiError(
  409,
  "EMAIL_TAKEN",
  "This email is already registered.",
);
const rounds = 12;
const fallback = bcrypt.hash(randomUUID(), rounds);
export function authService(db: Connection, env: Env) {
  const { User, Session } = authModels(db);
  const jwt = tokenService(env);
  type UserRecord = {
    _id: unknown;
    name: string;
    email: string;
    role: string;
  };
  const publicUser = (user: UserRecord) =>
    account.parse({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });
  function start(input: UserRecord) {
    const user = publicUser(input);
    const sid = randomUUID();
    const end = Math.floor(Date.now() / 1000) + sessionSeconds;
    const tokens = jwt.issue(user.id, sid, end);
    return {
      user,
      tokens,
      record: {
        _id: sid,
        user: user.id,
        refreshHash: digest(tokens.refresh),
        expiresAt: new Date(end * 1000),
      },
    };
  }
  async function register({ name, email, password }: Registration) {
    const passwordHash = await bcrypt.hash(password, rounds);
    try {
      return await db.transaction(async (session) => {
        const user = await new User({ name, email, passwordHash }).save({
          session,
        });
        const { record, ...result } = start(user);
        await new Session(record).save({ session });
        return result;
      });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === 11000)
        throw unavailable;
      throw error;
    }
  }
  async function login({ email, password }: Login) {
    const user = await User.findOne({ email }).select("+passwordHash");
    const matches = await bcrypt.compare(
      password,
      user?.passwordHash ?? (await fallback),
    );
    if (!user?.active || !matches)
      throw new ApiError(
        401,
        "INVALID_LOGIN",
        "The email or password is incorrect.",
      );
    const { record, ...result } = start(user);
    await Session.create(record);
    return result;
  }
  async function current(sub: string) {
    const user = await User.findOne({ _id: sub, active: true });
    if (!user) throw unauthorized();
    return publicUser(user);
  }
  async function authenticate(access: string | undefined, hasRefresh: boolean) {
    const claims = jwt.read("access", access);
    if (!claims) {
      if (hasRefresh)
        throw new ApiError(
          401,
          "REFRESH_REQUIRED",
          "Please renew your session.",
        );
      throw unauthorized();
    }
    const live = await Session.exists({
      _id: claims.sid,
      user: claims.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!live) throw unauthorized();
    return current(claims.sub);
  }
  async function refresh(value: string) {
    const claims = jwt.read("refresh", value);
    if (!claims) throw unauthorized();
    const { sub, sid, exp } = claims;
    const user = await current(sub);
    const tokens = jwt.issue(sub, sid, exp);
    // Only the request holding the current digest may advance this session.
    const changed = await Session.updateOne(
      {
        _id: sid,
        user: sub,
        refreshHash: digest(value),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
      { $set: { refreshHash: digest(tokens.refresh) }, $inc: { rotations: 1 } },
    );
    if (!changed.modifiedCount) throw unauthorized();
    return { tokens, user };
  }
  async function logout(access: string, refresh: string) {
    const claims = jwt.read("refresh", refresh) ?? jwt.read("access", access);
    if (claims)
      await Session.updateOne(
        { _id: claims.sid, user: claims.sub, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
  }
  return { register, login, authenticate, refresh, logout };
}
export type Auth = ReturnType<typeof authService>;
