import { Poster, Sticker } from "../../components/Sticker";
import { signals } from "../../components/Status";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Camera, MapPin, Plus } from "lucide-react";
import { reportApi, type ReportFilters } from "../../services/api/reportApi";
import { Action, Feedback } from "../../components/Controls";
import { useAccount } from "../auth/session";
import "./reports.css";

export function ReportFeed({
  filters,
  title,
  embedded = false,
}: {
  embedded?: boolean;
  filters: ReportFilters;
  title: string;
}) {
  const [page, setPage] = useState(1);
  const account = useAccount().data;
  const params = { ...filters, page };
  const { data, error, refetch } = useQuery({
    queryKey: filters.mine
      ? ["private", "reports", account?.id, params]
      : ["reports", "list", params],
    queryFn: ({ signal }) => reportApi.list(params, signal),
    retry: false,
    refetchInterval: 60000,
  });
  const path =
    "/report" + (filters.facilityId ? "?facility=" + filters.facilityId : "");
  return (
    <section className="observations" aria-label={title}>
      {!embedded && (
        <div className="section-head">
          <h2>{title}</h2>
          <Link className="action primary" to={path}>
            <Plus />
            Add report
          </Link>
        </div>
      )}
      {error ? (
        <>
          <Feedback error>{error.message}</Feedback>
          <Action onClick={() => void refetch()}>Retry</Action>
        </>
      ) : !data ? (
        <Feedback>Loading reports…</Feedback>
      ) : (
        <>
          {!data.data.length && (
            <div className="empty-feed">
              <Sticker kind="journal" />
              <div>
                <Feedback>No observations here yet.</Feedback>
                <p>
                  {filters.mine
                    ? "Add a report to start your contribution history."
                    : filters.radius
                      ? "Try a wider search by showing all reports."
                      : "Share what you saw on your last visit."}
                </p>
              </div>
            </div>
          )}
          <ul>
            {data.data.map((item) => (
              <li key={item.id}>
                <Link to={"/reports/" + item.id}>
                  <div className="report-meta">
                    {item.demo ? "Demo · " : ""}
                    {item.distance !== undefined
                      ? Math.round(item.distance) + " m · "
                      : ""}
                    <time dateTime={item.observedAt}>
                      {new Date(item.observedAt).toLocaleString()}
                    </time>
                    {item.assessment && (
                      <span
                        className={
                          "report-signal " +
                          (item.assessment.resolved
                            ? "verified"
                            : item.assessment.status)
                        }
                      >
                        {item.assessment.resolved
                          ? "Resolved"
                          : signals.find(
                              (s) => s.id === item.assessment?.status,
                            )?.title +
                            " · " +
                            item.assessment.score +
                            "/100"}
                      </span>
                    )}
                    {item.photoUrl && <Camera aria-label="Photo attached" />}
                  </div>
                  <strong>
                    {item.feature} · {item.condition} <ArrowUpRight />
                  </strong>
                  <p>
                    Reported by{" "}
                    <bdi>{item.reporterName ?? "Community member"}</bdi>
                  </p>
                  {!filters.facilityId && <p>{item.facilityName}</p>}
                  <p className="line-clamp-2">{item.description}</p>
                </Link>
              </li>
            ))}
          </ul>
          {data.meta.totalPages > 1 && (
            <div className="section-head">
              <Action disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Action>
              Page {page} of {data.meta.totalPages}
              <Action
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Action>
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function Reports() {
  const [near, setNear] = useState<ReportFilters>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  function locate() {
    if (near) return setNear(undefined);
    if (!navigator.geolocation)
      return setError("This device does not support location access.");
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPending(false);
        setError("");
        setNear({ lat: coords.latitude, lng: coords.longitude, radius: 3000 });
      },
      () => {
        setPending(false);
        setError(
          "Location unavailable. Check browser permissions or browse all reports.",
        );
      },
      { timeout: 10000 },
    );
  }
  return (
    <section className="wrap article reports-page">
      <Poster kind="reports">
        <div className="eyebrow">Community field notes</div>
        <h1>Reports</h1>
      </Poster>
      <p>
        These are individual observations. Check when each was made and confirm
        access before you travel.
      </p>
      <Action className="near-action" disabled={pending} onClick={locate}>
        <MapPin />
        {near ? "Show all reports" : pending ? "Locating…" : "Reports near me"}
      </Action>
      {error && <Feedback error>{error}</Feedback>}
      <ReportFeed
        key={near ? "near" : "all"}
        filters={near ?? {}}
        title={near ? "Within 3 km" : "Latest observations"}
      />
    </section>
  );
}
