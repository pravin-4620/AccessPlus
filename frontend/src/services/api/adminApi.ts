import {
  accessResult,
  adminReports,
  analyticsResponse,
  auditResponse,
  directory,
  moderationResult,
  type AccessInput,
  type ModerationInput,
} from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";
type Search = { q: string; page: number };
export type Decision =
  | { id: string; action: "access"; input: AccessInput }
  | { id: string; action: "moderate"; input: ModerationInput };
function get<T>(
  path: string,
  params: object,
  signal: AbortSignal,
  schema: { parse: (data: unknown) => T },
) {
  return authenticated(async () =>
    schema.parse((await http.get("/admin/" + path, { params, signal })).data),
  );
}
export const adminApi = {
  users: (params: Search, signal: AbortSignal) =>
    get("users", params, signal, directory),
  reports: (params: Search & { state: string }, signal: AbortSignal) =>
    get("reports", params, signal, adminReports),
  analytics: (period: string, signal: AbortSignal) =>
    get("analytics", { period }, signal, analyticsResponse),
  logs: (params: Search, signal: AbortSignal) =>
    get("logs", params, signal, auditResponse),
  decide: (decision: Decision) =>
    authenticated(async () => {
      if (decision.action === "access")
        return accessResult.parse(
          (
            await http.patch(
              "/admin/users/" + decision.id + "/access",
              decision.input,
            )
          ).data,
        ).message;
      return moderationResult.parse(
        (
          await http.patch(
            "/admin/reports/" + decision.id + "/moderate",
            decision.input,
          )
        ).data,
      ).message;
    }),
};
