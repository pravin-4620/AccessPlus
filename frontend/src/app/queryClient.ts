import { QueryClient } from "@tanstack/react-query";
export const queryClient = new QueryClient({
  defaultOptions: {
    // An offline decision must fail visibly rather than execute later on reconnect.
    mutations: { networkMode: "always", retry: false },
    queries: { refetchOnReconnect: true },
  },
});
