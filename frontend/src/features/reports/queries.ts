import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { reportApi } from "../../services/api/reportApi";
export function useReport(id: string) {
  return useQuery({
    queryKey: ["reports", id],
    refetchInterval: 60000,
    queryFn: ({ signal }) => reportApi.get(id, signal),
    enabled: !!id,
    retry: false,
  });
}
export function useSubmitReport() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: reportApi.submit,
    retry: false,
    networkMode: "always",
    gcTime: 0,
    onSuccess: (item) => {
      void cache.invalidateQueries({ queryKey: ["facilities"] });
      void cache.invalidateQueries({ queryKey: ["checks", item.id] });
      cache.setQueryData(["reports", item.id], item);
      void cache.invalidateQueries({ queryKey: ["reports"] });
      void cache.invalidateQueries({ queryKey: ["private", "contributions"] });
      void cache.invalidateQueries({ queryKey: ["private", "reports"] });
      navigate("/reports/" + item.id, {
        replace: true,
        state: { saved: item.revision },
      });
    },
  });
}
