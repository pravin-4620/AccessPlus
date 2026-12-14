import { Checks } from "../verification/Checks";
import { Link, useParams, useLocation } from "react-router-dom";
import { ArrowLeft, MapPin, Pencil } from "lucide-react";
import { Action, Feedback } from "../../components/Controls";
import { useAccount } from "../auth/session";
import { useReport } from "./queries";
export function ReportDetail() {
  const { id = "" } = useParams();
  const { data: item, error, refetch } = useReport(id);
  const account = useAccount().data;
  const { state } = useLocation();
  return (
    <section className="wrap article entry">
      <Link className="more" to="/reports">
        <ArrowLeft />
        All reports
      </Link>
      {error ? (
        <>
          <Feedback error>{error.message}</Feedback>
          <Action onClick={() => void refetch()}>Retry</Action>
        </>
      ) : !item ? (
        <Feedback>Loading report…</Feedback>
      ) : (
        <>
          {state?.saved === item.revision && account?.id === item.authorId && (
            <Feedback>
              {item.revision === 1 ? "Report submitted." : "Report updated."}
            </Feedback>
          )}
          <div className="eyebrow">
            {item.demo ? "Demo · " : ""}Community observation ·{" "}
            {item.assessment?.resolved
              ? "Resolved"
              : item.assessment?.confirmations
                ? "Community checked"
                : "Reported"}
          </div>
          <h1>{item.feature}</h1>
          <h2>
            {item.assessment?.resolved && "Originally · "}
            {item.condition}
          </h2>
          <p>
            Reported by <bdi>{item.reporterName ?? "Community member"}</bdi>
          </p>
          <Link className="more" to={"/facilities/" + item.facilityId}>
            <MapPin />
            {item.facilityName}
          </Link>
          <div>
            <Link
              className="more"
              to={`/explore?map=${item.location.coordinates[1]},${item.location.coordinates[0]},16&place=${item.facilityId}`}
            >
              View on Explore
            </Link>
          </div>
          <p className="report-meta">
            Observed{" "}
            <time dateTime={item.observedAt}>
              {new Date(item.observedAt).toLocaleString()}
            </time>
          </p>
          <p className="entry-text">{item.description}</p>
          {item.photoUrl && (
            <a href={item.photoUrl}>
              <img
                src={item.photoUrl}
                alt={
                  "Evidence for " + item.feature + " at " + item.facilityName
                }
              />
            </a>
          )}
          <p className="report-meta">
            Revision {item.revision} · Saved{" "}
            {new Date(item.updatedAt).toLocaleString()}
          </p>
          {account?.id === item.authorId && !item.assessment?.resolved && (
            <Link className="action primary" to={"/reports/" + id + "/edit"}>
              <Pencil />
              Edit report
            </Link>
          )}
          <Checks key={item.id + ":" + item.revision} item={item} />
        </>
      )}
    </section>
  );
}
