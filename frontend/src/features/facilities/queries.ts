import { useQuery } from "@tanstack/react-query";
import { facilityApi, type PlaceQuery } from "../../services/api/facilityApi";
import type { Facility } from "@accessplus/shared";
import { signals } from "../../components/Status";
export function useFacilities(
  params: PlaceQuery,
  enabled = true,
  interval = 60000,
) {
  return useQuery({
    queryKey: ["facilities", params],
    refetchInterval: interval,
    refetchOnMount: "always",
    queryFn: ({ signal }) => facilityApi.list(params, signal),
    enabled,
    retry: false,
    staleTime: 30000,
  });
}
export function useFacility(id: string) {
  return useQuery({
    queryKey: ["facilities", "detail", id],
    refetchInterval: 60000,
    queryFn: ({ signal }) => facilityApi.get(id, signal),
    retry: false,
    enabled: !!id,
  });
}
export const statusOf = (item: Facility) =>
  signals.find((s) => s.id === item.status)!;
export function pointOf(item: Facility): [number, number] {
  const [x, y] = item.location.coordinates;
  return [y, x];
}
