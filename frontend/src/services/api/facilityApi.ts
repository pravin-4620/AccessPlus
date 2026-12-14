import {
  facilityResponse,
  placesResponse,
  areasResponse,
  type FacilityInput,
} from "@accessplus/shared";
import { http } from "../http";
import { authenticated } from "./authApi";
export type PlaceQuery = {
  q?: string;
  status?: string;
  feature?: string;
  category?: string;
  page?: number;
  bbox?: string;
  lat?: number;
  lng?: number;
  radius?: number;
};
export const facilityApi = {
  async list(params: PlaceQuery, signal: AbortSignal) {
    const endpoint = params.radius ? "/facilities/nearby" : "/facilities";
    return placesResponse.parse(
      (await http.get(endpoint, { params, signal })).data,
    );
  },
  async get(id: string, signal: AbortSignal) {
    return facilityResponse.parse(
      (await http.get("/facilities/" + encodeURIComponent(id), { signal }))
        .data,
    ).data;
  },
  async areas(q: string) {
    return areasResponse.parse(
      (await http.get("/geocoding/search", { params: { q } })).data,
    ).data;
  },
  save: ({ id, input }: { id?: string; input: FacilityInput }) =>
    authenticated(async () => {
      const result = id
        ? await http.patch("/facilities/" + id, input)
        : await http.post("/facilities", input);
      return facilityResponse.parse(result.data).data;
    }),
};
