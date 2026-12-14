import { notificationsResponse, readResponse } from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";
export const notificationApi = {
  list: (page: number, signal: AbortSignal) =>
    authenticated(async () => {
      const response = await http.get("/notifications", {
        params: { page },
        signal,
      });
      return notificationsResponse.parse(response.data);
    }),
  read: (id: string) =>
    authenticated(async () => {
      const response = await http.patch("/notifications/" + id + "/read", {});
      return readResponse.parse(response.data).data;
    }),
};
