import { Poster } from "../components/Sticker";
import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw } from "lucide-react";
import { getHealth } from "../services/healthApi";
import { Action, Feedback } from "../components/Controls";
export default function Readiness() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
    retry: false,
    networkMode: "always",
    refetchInterval: 30000,
  });
  return (
    <section className="wrap article">
      <Poster kind="admin">
        <div className="eyebrow">
          <Activity />
          AccessPlus
        </div>
        <h1>Service readiness</h1>
      </Poster>
      <Feedback error={!!error}>
        {error ? (
          error.message
        ) : data ? (
          <>
            <p>API ready · MongoDB {data.database}</p>
            <p>
              Last checked{" "}
              <time dateTime={data.checkedAt}>
                {new Date(data.checkedAt).toLocaleTimeString()}
              </time>
            </p>
          </>
        ) : (
          "Checking services…"
        )}
      </Feedback>
      <Action
        className="primary"
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        <RefreshCw />
        {isFetching ? "Checking…" : "Check again"}
      </Action>
    </section>
  );
}
