import { checksResponse, type CheckKind } from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";
export const verificationApi = {
  async list(id: string, page: number, signal: AbortSignal, signedIn: boolean) {
    const get = async () => {
      const response = await http.get(
        (signedIn ? "/users/me" : "") + "/reports/" + id + "/verifications",
        {
          params: { page },
          signal,
        },
      );
      return checksResponse.parse(response.data).data;
    };
    return signedIn ? authenticated(get) : get();
  },
  submit({
    id,
    kind,
    revision,
  }: {
    id: string;
    kind: CheckKind;
    revision: number;
  }) {
    return authenticated(async () => {
      const response = await http.post("/reports/" + id + "/" + kind, {
        revision,
      });
      return checksResponse.parse(response.data).data;
    });
  },
};
