import { z } from "zod";
import { areasResponse } from "@accessplus/shared";
import { ApiError } from "../middleware/errors.ts";

const raw = z.array(
  z.object({
    display_name: z.string(),
    lat: z.coerce.number(),
    lon: z.coerce.number(),
  }),
);
type Areas = z.infer<typeof areasResponse>["data"];
export function geocoder(endpoint: string, origin: string) {
  const cache = new Map<string, { until: number; places: Areas }>();
  let nextRequest = 0;
  let busy = false;
  return async (query: string) => {
    const key = query.toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.places;
    if (busy || Date.now() < nextRequest)
      throw new ApiError(
        429,
        "WAIT",
        "Please wait a moment before searching again.",
      );
    nextRequest = Date.now() + 1100;
    busy = true;
    try {
      const url = new URL(endpoint);
      url.search = new URLSearchParams({
        q: query,
        format: "jsonv2",
        limit: "5",
      }).toString();
      const response = await fetch(url, {
        headers: {
          "User-Agent": "AccessPlus/0.4 (" + origin + ")",
          "Accept-Language": "en",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error();
      const places = raw
        .parse(await response.json())
        .map((r) => ({ label: r.display_name, lat: r.lat, lng: r.lon }));
      if (cache.size >= 250) cache.delete(cache.keys().next().value!);
      cache.set(key, { places, until: Date.now() + 86400000 });
      return places;
    } catch {
      throw new ApiError(
        503,
        "GEOCODER_UNAVAILABLE",
        "Area lookup is unavailable. Search facilities or move the map.",
      );
    } finally {
      busy = false;
    }
  };
}
