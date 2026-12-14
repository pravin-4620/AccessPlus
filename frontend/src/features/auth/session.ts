import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Account } from "@accessplus/shared";
import { authApi } from "../../services/api/authApi";
const key = ["account"] as const;
export function useAccount() {
  return useQuery({
    queryKey: key,
    queryFn: authApi.current,
    retry: false,
    staleTime: 15000,
    refetchOnWindowFocus: "always",
    refetchInterval: 60000,
    networkMode: "always",
  });
}
export function useSessionSync() {
  const cache = useQueryClient();
  useEffect(() => {
    if (!window.BroadcastChannel) return;
    const channel = new BroadcastChannel("accessplus-account");
    channel.onmessage = () => {
      cache.removeQueries({ queryKey: ["private"] });
      void cache.invalidateQueries({ queryKey: key });
    };
    return () => channel.close();
  }, [cache]);
}
export function useAccountChange<T>(
  action: (data: T) => Promise<Account | null>,
) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: action,
    gcTime: 0,
    networkMode: "always",
    onSuccess: async (user) => {
      await cache.cancelQueries({ queryKey: key });
      cache.removeQueries({ queryKey: ["private"] });
      cache.setQueryData(key, user);
      if (window.BroadcastChannel) {
        const channel = new BroadcastChannel("accessplus-account");
        channel.postMessage("changed");
        channel.close();
      }
    },
  });
}
