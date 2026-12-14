import { Poster } from "../../components/Sticker";
import { useContext, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bell,
  ArrowUpRight,
  Check,
  CheckCheck,
  ArrowLeftRight,
  Clock3,
} from "lucide-react";
import { Action, Feedback } from "../../components/Controls";
import { notificationApi } from "../../services/api/notificationApi";
import { useAccount } from "../auth/session";
import { LiveContext } from "./live";
import "./inbox.css";
const labels = {
  verified: { text: "Report confirmed", icon: Check },
  disputed: { text: "Report disputed", icon: ArrowLeftRight },
  clearance: { text: "One visitor reported the barrier cleared", icon: Clock3 },
  resolved: { text: "Barrier resolved", icon: CheckCheck },
};
function useInbox(user: string, page: number) {
  return useQuery({
    queryKey: ["private", "notifications", user, page],
    queryFn: ({ signal }) => notificationApi.list(page, signal),
    enabled: !!user,
    refetchInterval: 60000,
    staleTime: 15000,
    retry: false,
  });
}
export function InboxLink({
  user,
  live,
  close,
}: {
  user: string;
  live: boolean;
  close: () => void;
}) {
  const { data, error } = useInbox(user, 1);
  const count = data?.meta.unread;
  const label =
    "Notifications" +
    (error
      ? ", unavailable"
      : count === undefined
        ? ""
        : ", " + count + " unread");
  return (
    <Link
      className="inbox-link"
      to="/notifications"
      onClick={close}
      aria-label={label}
      title={label}
      data-live={live}
    >
      <Bell aria-hidden="true" />
      {!!count && <b>{count > 99 ? "99+" : count}</b>}
      <span className="sr-only" aria-live="polite">
        {label}
      </span>
    </Link>
  );
}
export function Inbox() {
  const live = useContext(LiveContext);
  const [page, setPage] = useState(1);
  const user = useAccount().data?.id ?? "";
  const { data, error, refetch } = useInbox(user, page);
  const cache = useQueryClient();
  const mark = useMutation({
    mutationFn: notificationApi.read,
    retry: false,
    onSuccess: () =>
      cache.invalidateQueries({ queryKey: ["private", "notifications", user] }),
  });
  return (
    <section className="wrap article inbox">
      <Poster kind="star">
        <div className="eyebrow">
          <Bell />
          Community activity
        </div>
        <h1>Notifications</h1>
      </Poster>
      {error ? (
        <>
          <Feedback error>{error.message}</Feedback>
          <Action onClick={() => void refetch()}>Try again</Action>
        </>
      ) : !data ? (
        <Feedback>Loading notifications…</Feedback>
      ) : (
        <>
          <div className="inbox-meta">
            <span>{data.meta.unread} unread · Checks on your reports</span>
            <span className="delivery" aria-live="polite" data-connected={live}>
              {live ? "Live updates" : "Periodic updates"}
            </span>
          </div>
          {mark.error && <Feedback error>{mark.error.message}</Feedback>}
          {mark.isSuccess && (
            <span role="status" className="sr-only">
              Notification marked as read.
            </span>
          )}
          {!data.data.length ? (
            <Feedback>
              When someone checks your report, their update will appear here.
            </Feedback>
          ) : (
            <ol>
              {data.data.map((n) => {
                const { text, icon: Icon } = labels[n.kind];
                return (
                  <li key={n.id} className={n.read ? "" : "unread"}>
                    <Icon aria-hidden="true" />
                    <div>
                      <time dateTime={n.createdAt}>
                        {new Date(n.createdAt).toLocaleString()}
                      </time>
                      <h2>{text}</h2>
                      <Link className="more" to={"/reports/" + n.reportId}>
                        {n.facilityName} · {n.feature} · Rev {n.revision}
                        <ArrowUpRight />
                      </Link>
                    </div>
                    {n.read ? (
                      <span className="read-label">Read</span>
                    ) : (
                      <Action
                        disabled={mark.isPending}
                        onClick={() => mark.mutate(n.id)}
                      >
                        Mark as read
                      </Action>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {data.meta.totalPages > 1 && (
            <div className="section-head">
              <Action disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Action>
              <span>
                {page} / {data.meta.totalPages}
              </span>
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
