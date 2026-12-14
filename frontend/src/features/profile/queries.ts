import { useQuery, keepPreviousData } from "@tanstack/react-query";
import type { ActivityFilter } from "@accessplus/shared";
import { userApi } from "../../services/api/userApi";
export function useContributions(
  id: string,
  filter: ActivityFilter,
  page: number,
) {
  return useQuery({
    queryKey: ["private", "contributions", id, filter, page],
    queryFn: ({ signal }) => userApi.contributions(filter, page, signal),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 15000,
    refetchInterval: 60000,
  });
}
