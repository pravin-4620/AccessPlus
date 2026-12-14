import { health } from "@accessplus/shared";
import { http } from "./http";
export async function getHealth({ signal }: { signal: AbortSignal }) {
  const response = await http.get<unknown>("/health", { signal });
  const parsed = health.safeParse(response.data);
  if (!parsed.success) throw new Error("Unexpected API health response.");
  return parsed.data.data;
}
