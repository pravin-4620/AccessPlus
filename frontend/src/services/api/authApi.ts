import {
  identity,
  signedOut,
  type Registration,
  type Login,
} from "@accessplus/shared";
import { http, RequestError } from "../http";
const me = async () => identity.parse((await http.get("/auth/me")).data).data;
const refresh = async () =>
  identity.parse((await http.post("/auth/refresh", {})).data).data;

// Serialize cookie changes across tabs. A waiting tab checks the current
// identity first, so it can use a renewal completed by another tab.
let queue: Promise<unknown> = Promise.resolve();
async function serialized<T>(action: () => Promise<T>): Promise<T> {
  if (navigator.locks)
    return navigator.locks.request("accessplus-auth", action);
  const next = queue.then(action, action);
  queue = next.catch(() => undefined);
  return next;
}
async function current() {
  return serialized(async () => {
    try {
      try {
        return await me();
      } catch (error) {
        if (error instanceof RequestError && error.code === "REFRESH_REQUIRED")
          return await refresh();
        throw error;
      }
    } catch (error) {
      if (error instanceof RequestError && error.code === "SIGN_IN_REQUIRED")
        return null;
      throw error;
    }
  });
}
export const authApi = {
  current,
  register: (data: Registration) =>
    serialized(
      async () =>
        identity.parse((await http.post("/auth/register", data)).data).data,
    ),
  login: (data: Login) =>
    serialized(
      async () =>
        identity.parse((await http.post("/auth/login", data)).data).data,
    ),
  logout: () =>
    serialized(
      async () =>
        signedOut.parse((await http.post("/auth/logout", {})).data).data,
    ),
};
export async function authenticated<T>(request: () => Promise<T>) {
  try {
    return await request();
  } catch (error) {
    if (
      error instanceof RequestError &&
      error.code === "REFRESH_REQUIRED" &&
      (await current())
    )
      return request();
    throw error;
  }
}
