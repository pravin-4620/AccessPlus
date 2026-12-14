import {
  contributionsResponse,
  identity,
  type ActivityFilter,
} from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";

export const userApi = {
  contributions: (filter: ActivityFilter, page: number, signal: AbortSignal) =>
    authenticated(async () => {
      const response = await http.get("/users/me/contributions", {
        params: { filter, page },
        signal,
      });
      return contributionsResponse.parse(response.data);
    }),
  rename: (name: string) =>
    authenticated(async () => {
      const response = await http.patch("/users/me", { name });
      return identity.parse(response.data).data;
    }),
};
