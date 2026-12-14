import axios from "axios";
import { z } from "zod";
import { failure } from "@accessplus/shared";
const base = import.meta.env.VITE_API_BASE_URL;
const url = z
  .url({ protocol: /^https?$/ })
  .safeParse(base === "/api/v1" ? window.location.origin + base : base);
if (!url.success) throw new Error("Invalid VITE_API_BASE_URL");
export const http = axios.create({
  baseURL: url.data,
  timeout: 6000,
  withCredentials: true,
});
export class RequestError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const parsed = failure.safeParse(error.response?.data);
      if (parsed.success) {
        const id = error.response?.headers["x-request-id"];
        const reference =
          error.response &&
          error.response.status >= 500 &&
          typeof id === "string" &&
          /^[a-f0-9-]{36}$/.test(id)
            ? " Reference " + id
            : "";
        throw new RequestError(
          parsed.data.errors[0]?.code ?? "REQUEST_FAILED",
          parsed.data.message + reference,
        );
      }
      if (!error.response) throw new Error("Cannot reach the AccessPlus API.");
      throw new Error(
        "API request failed (HTTP " + error.response.status + ").",
      );
    }
    throw error;
  },
);
