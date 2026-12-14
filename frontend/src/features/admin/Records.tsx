import { Link } from "react-router-dom";
import { ArrowUpRight, Pencil, Plus } from "lucide-react";
import type { AdminReport } from "@accessplus/shared";
import { adminApi } from "../../services/api/adminApi";
import { Action, Feedback } from "../../components/Controls";
import { useFacilities, statusOf } from "../facilities/queries";
import { useAdminData } from "./queries";
import { Results, useReview, useFilters } from "./Controls";

export function Moderation() {
  const { page, q, search, pager, params, update } = useFilters();
  const state = params.get("state") ?? "pending";
  const options = { page, q, state };
  const query = useAdminData("reports", options, (signal) =>
    adminApi.reports(options, signal),
  );
  const { ask, controls } = useReview();
  function decide(item: AdminReport, hide: boolean) {
    const label = hide
      ? "Hide"
      : item.state === "hidden"
        ? "Restore"
        : "Approve";
    const consequence = hide
      ? "This removes the report from public results and facility scoring. Its history is retained."
      : item.state === "hidden"
        ? "This republishes the report and re-evaluates the facility."
        : "This completes the review. Community verification remains separate.";
    ask({
      title: label + " report?",
      detail: item.facilityName + " · " + item.feature + ". " + consequence,
      make: (reason) => ({
        id: item.id,
        action: "moderate",
        input: {
          version: item.version,
          revision: item.revision,
          state: hide ? "hidden" : "approved",
          reason,
        },
      }),
    });
  }
  return (
    <>
      <div className="ops-toolbar">
        <label>
          Queue{" "}
          <select
            value={state}
            onChange={(e) => update("state", e.target.value)}
          >
            <option value="pending">Awaiting review</option>
            <option value="disputed">Disputed</option>
            <option value="approved">Approved</option>
            <option value="hidden">Hidden</option>
            <option value="all">All reports</option>
          </select>
        </label>
        {search("Search reports")}
      </div>
      <p>
        Pending reports remain public. Approval records a review without
        changing community verification.
      </p>
      {controls}
      <Results query={query}>
        {({ data, meta }) => (
          <>
            <div className="ops-count">{meta.total} matching reports</div>
            {!data.length && <Feedback>No reports in this view.</Feedback>}
            <ol className="ops-list">
              {data.map((item) => (
                <li key={item.id}>
                  <div>
                    <div className="ops-meta">
                      {item.demo ? "Demo · " : ""}
                      {item.state} · Revision {item.revision} ·{" "}
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                    <h2>{item.facilityName}</h2>
                    <strong>
                      {item.feature} · {item.condition}
                    </strong>
                    <p>
                      Reported by{" "}
                      <bdi>{item.reporterName ?? "Community member"}</bdi>
                    </p>
                    <p className="ops-description">{item.description}</p>
                    {item.assessment && (
                      <p>
                        {item.assessment.resolved ? "Resolved · " : ""}
                        {item.assessment.confirmations} confirmations ·{" "}
                        {item.assessment.disputes} disputes ·{" "}
                        {item.assessment.score}/100 evidence
                      </p>
                    )}
                    <div className="ops-actions">
                      {item.state !== "hidden" && (
                        <Link className="more" to={"/reports/" + item.id}>
                          Open report <ArrowUpRight />
                        </Link>
                      )}
                      {item.photoUrl && (
                        <a
                          className="more"
                          href={item.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View photo <ArrowUpRight />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="ops-actions">
                    {item.state !== "approved" && (
                      <Action
                        className="primary"
                        onClick={() => decide(item, false)}
                      >
                        {item.state === "hidden" ? "Restore" : "Approve"}
                      </Action>
                    )}
                    {item.state !== "hidden" && (
                      <Action onClick={() => decide(item, true)}>
                        Hide report
                      </Action>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {pager(meta.totalPages)}
          </>
        )}
      </Results>
    </>
  );
}

export function Members() {
  const { page, q, search, pager } = useFilters();
  const query = useAdminData("users", { page, q }, (signal) =>
    adminApi.users({ page, q }, signal),
  );
  const { ask, controls } = useReview();
  return (
    <>
      {search("Search name or email")}
      {controls}
      <Results query={query}>
        {({ data }) => (
          <>
            {!data.users.length && <Feedback>No matching members.</Feedback>}
            <ul className="ops-list">
              {data.users.map((user) => (
                <li key={user.id}>
                  <div>
                    <div className="ops-meta">
                      {user.role === "admin" ? "Administrator" : "Member"} ·{" "}
                      {user.active ? "Active" : "Suspended"}
                    </div>
                    <h2>{user.name}</h2>
                    <p>{user.email}</p>
                  </div>
                  {user.role === "admin" ? (
                    <span className="ops-meta">Protected</span>
                  ) : (
                    <Action
                      onClick={() =>
                        ask({
                          title: user.active
                            ? "Suspend account?"
                            : "Reinstate account?",
                          detail:
                            user.email +
                            ". " +
                            (user.active
                              ? "All sessions will end. Existing reports stay visible."
                              : "This member will be able to sign in again."),
                          make: (reason) => ({
                            action: "access",
                            id: user.id,
                            input: { active: !user.active, reason },
                          }),
                        })
                      }
                    >
                      {user.active ? "Suspend" : "Reinstate"}
                    </Action>
                  )}
                </li>
              ))}
            </ul>
            {pager(data.totalPages)}
          </>
        )}
      </Results>
    </>
  );
}

export function Facilities() {
  const { page, q, search, pager } = useFilters();
  const query = useFacilities({ page, q });
  return (
    <>
      <div className="ops-toolbar">
        {search("Search facilities")}
        <Link to="/admin/facilities/new" className="action primary">
          <Plus />
          Add place
        </Link>
      </div>
      <Results query={query}>
        {({ data, meta }) => (
          <>
            <div className="ops-count">{meta.total} places</div>
            {!data.length && <Feedback>No matching places.</Feedback>}
            <ul className="ops-list">
              {data.map((item) => (
                <li key={item.id}>
                  <div>
                    <div className="ops-meta">
                      {item.demo ? "Demo · " : ""}
                      {item.category} · {statusOf(item).title}
                    </div>
                    <h2>
                      <Link to={"/facilities/" + item.id}>{item.name}</Link>
                    </h2>
                    <p>{item.address}</p>
                  </div>
                  <Link className="more" to={"/admin/facilities/" + item.id}>
                    <Pencil />
                    Edit place
                  </Link>
                </li>
              ))}
            </ul>
            {pager(meta.totalPages)}
          </>
        )}
      </Results>
    </>
  );
}

const actions = {
  "report.approve": "Report approved",
  "report.hide": "Report hidden",
  "report.restore": "Report restored",
  "user.bootstrap": "Local administrator configured",
  "user.suspend": "Account suspended",
  "user.reinstate": "Account reinstated",
  "facility.create": "Facility added",
  "facility.edit": "Facility edited",
};
export function Audit() {
  const { page, q, search, pager } = useFilters();
  const query = useAdminData("logs", { page, q }, (signal) =>
    adminApi.logs({ page, q }, signal),
  );
  return (
    <>
      {search("Search audit log")}
      <Results query={query}>
        {({ data, meta }) => (
          <>
            <div className="ops-count">{meta.total} decisions</div>
            {!data.length && <Feedback>No matching decisions.</Feedback>}
            <ol className="ops-list">
              {data.map((entry) => (
                <li key={entry.id}>
                  <div>
                    <div className="ops-meta">
                      <time dateTime={entry.at}>
                        {new Date(entry.at).toLocaleString()}
                      </time>{" "}
                      · {entry.actor}
                    </div>
                    <h2>{actions[entry.action]}</h2>
                    <strong>{entry.target}</strong>
                    <p>{entry.reason}</p>
                    <details>
                      <summary>Change details</summary>
                      <p>Before · {entry.before}</p>
                      <p>After · {entry.after}</p>
                      <p>Record ID · {entry.targetId}</p>
                      <p>Administrator ID · {entry.actorId}</p>
                    </details>
                  </div>
                </li>
              ))}
            </ol>
            {pager(meta.totalPages)}
          </>
        )}
      </Results>
    </>
  );
}
