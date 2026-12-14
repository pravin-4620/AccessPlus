import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../../services/api/adminApi";
import { useAccount } from "../auth/session";
export function useAdminData<T>(
  section: string,
  params: object,
  read: (signal: AbortSignal) => Promise<T>,
) {
  const user = useAccount().data;
  return useQuery({
    queryKey: ["private", "admin", user?.id, section, params],
    enabled: user?.role === "admin",
    queryFn: ({ signal }) => read(signal),
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
}
export function useDecision() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: adminApi.decide,
    retry: false,
    gcTime: 0,
    onSettled: () => {
      for (const queryKey of [
        ["private", "admin"],
        ["reports"],
        ["checks"],
        ["facilities"],
        ["private", "contributions"],
        ["private", "reports"],
        ["private", "notifications"],
      ])
        void cache.invalidateQueries({ queryKey });
    },
  });
}
