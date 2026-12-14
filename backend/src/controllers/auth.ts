import type { RequestHandler, Response } from "express";
import { identity, signedOut } from "@accessplus/shared";
import type { Auth } from "../services/auth/index.ts";
import type { Tokens } from "../services/auth/tokens.ts";
export function authController(auth: Auth, secure: boolean) {
  const options = {
    secure,
    httpOnly: true,
    sameSite: "strict" as const,
    path: "/api/v1",
  };
  function send(
    res: Response,
    result: { tokens: Tokens; user: unknown },
    status = 200,
  ) {
    const { tokens, user } = result;
    res.cookie("ap_access", tokens.access, {
      ...options,
      expires: new Date(tokens.accessEnd * 1000),
    });
    res.cookie("ap_refresh", tokens.refresh, {
      ...options,
      expires: new Date(tokens.end * 1000),
    });
    res.status(status).json(
      identity.parse({
        success: true,
        message: "Signed in",
        data: user,
        meta: {},
      }),
    );
  }
  const register: RequestHandler = async (req, res) =>
    send(res, await auth.register(req.body), 201);
  const login: RequestHandler = async (req, res) =>
    send(res, await auth.login(req.body));
  const refresh: RequestHandler = async (req, res) =>
    send(res, await auth.refresh(req.cookies.ap_refresh));
  const logout: RequestHandler = async (req, res) => {
    await auth.logout(req.cookies.ap_access, req.cookies.ap_refresh);
    res.clearCookie("ap_access", options);
    res.clearCookie("ap_refresh", options);
    res.json(
      signedOut.parse({
        success: true,
        message: "Signed out",
        data: null,
        meta: {},
      }),
    );
  };
  const me: RequestHandler = (_req, res) => {
    res.json(
      identity.parse({
        success: true,
        message: "Account details",
        data: res.locals.account,
        meta: {},
      }),
    );
  };
  return { register, login, refresh, logout, me };
}
