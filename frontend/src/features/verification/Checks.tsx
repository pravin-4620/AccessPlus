import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Check, ArrowLeftRight, CheckCheck } from "lucide-react";
import { type Report, type CheckKind } from "@accessplus/shared";
import { verificationApi } from "../../services/api/verificationApi";
import { Action, Feedback } from "../../components/Controls";
import { signals } from "../../components/Status";
import { useAccount } from "../auth/session";
import "./checks.css";

const choices = {
  verify: { label: "Confirm report", past: "Confirmed", icon: Check },
  dispute: { label: "Dispute report", past: "Disputed", icon: ArrowLeftRight },
  resolve: {
    label: "Barrier cleared",
    past: "Reported clear",
    icon: CheckCheck,
  },
};
export function Checks({ item }: { item: Report }) {
  const [page, setPage] = useState(1);
  const account = useAccount().data;
  const cache = useQueryClient();
  const key = ["checks", item.id, account?.id ?? "public"];
  const { data, error, refetch } = useQuery({
    queryKey: [...key, page],
    queryFn: ({ signal }) =>
      verificationApi.list(item.id, page, signal, !!account),
    retry: false,
    refetchInterval: 60000,
  });
  const save = useMutation({
    mutationFn: verificationApi.submit,
    retry: false,
    onSuccess(result) {
      setPage(1);
      cache.setQueryData([...key, 1], result);
    },
    onSettled() {
      for (const queryKey of [
        key,
        ["reports"],
        ["private", "contributions"],
        ["private", "reports"],
        ["facilities"],
      ])
        void cache.invalidateQueries({ queryKey });
    },
  });
  if (error)
    return (
      <>
        <Feedback error>{error.message}</Feedback>
        <Action onClick={() => void refetch()}>Retry checks</Action>
      </>
    );
  if (!data) return <Feedback>Loading community checks…</Feedback>;
  const a = data.assessment;
  const own = account?.id === item.authorId;
  const voted = data.checked;
  function submit(kind: CheckKind) {
    save.mutate({ id: item.id, kind, revision: item.revision });
  }
  return (
    <section className="checks" aria-label="Community checks">
      <div className="checks-head">
        <h2>Community checks</h2>
        <span className="eyebrow">
          {a.resolved
            ? "Resolved"
            : signals.find((s) => s.id === a.status)?.title}
        </span>
      </div>
      {!a.resolved && (
        <>
          <div className="strength">
            <strong>{a.score} / 100</strong>
            <span>Evidence strength</span>
          </div>
          <div className="strength-track" aria-hidden="true">
            <div style={{ width: a.score + "%" }} />
          </div>
          <p>
            Age, photos, contributor history and independent checks affect this
            score. It does not predict your chance of access.{" "}
            <Link to="/guide#evidence">How it works</Link>
          </p>
          <p>
            {a.confirmations} confirmations · {a.disputes} disputes
            {item.condition !== "Accessible" &&
              " · " + a.clear + " of 2 clear checks"}
          </p>
          {a.clear > 0 && (
            <p>
              One more independent visitor must confirm the fix within 24 hours
              of the first clear check.
            </p>
          )}
          {a.verifiedAt && (
            <p>Last confirmed {new Date(a.verifiedAt).toLocaleString()}</p>
          )}
        </>
      )}
      {save.error && <Feedback error>{save.error.message}</Feedback>}
      {save.isSuccess && <Feedback>Check recorded.</Feedback>}
      {a.resolved ? (
        <p>
          Two visitors confirmed this barrier cleared. Check the facility for
          current conditions.
        </p>
      ) : own ? (
        <p>
          Other visitors can check this report. Editing starts a new round of
          checks.
        </p>
      ) : !account ? (
        <Link
          className="more"
          to="/login"
          state={{ from: "/reports/" + item.id }}
        >
          Sign in to check this report
        </Link>
      ) : voted ? (
        <>
          <p>You’ve checked this revision.</p>
          {data.canClear && (
            <>
              <p>
                Back at this location? If you see the barrier is gone, update
                your check.
              </p>
              <Action
                disabled={save.isPending || data.revision !== item.revision}
                onClick={() => submit("resolve")}
              >
                <CheckCheck />
                Barrier cleared
              </Action>
            </>
          )}
        </>
      ) : (
        page === 1 && (
          <>
            <p>
              Only respond if you’ve just seen this feature. Only your latest
              check counts.
              {item.condition !== "Accessible" &&
                " Two visitors must report it clear within 24 hours to close the issue."}
            </p>
            <div className="check-actions">
              {(["verify", "dispute", "resolve"] as const).map((kind) => {
                if (kind === "resolve" && item.condition === "Accessible")
                  return null;
                const { label, icon: Icon } = choices[kind];
                return (
                  <Action
                    key={kind}
                    className={kind === "verify" ? "primary" : ""}
                    disabled={save.isPending || data.revision !== item.revision}
                    onClick={() => submit(kind)}
                  >
                    <Icon />
                    {label}
                  </Action>
                );
              })}
            </div>
          </>
        )
      )}
      <h3>Activity · {data.total}</h3>
      {!data.total && <p>No independent checks yet.</p>}
      <ol>
        {data.events.map((e) => (
          <li key={e.id}>
            <span>
              {choices[e.kind].past} · Rev {e.revision}
            </span>
            <time dateTime={e.at}>{new Date(e.at).toLocaleString()}</time>
          </li>
        ))}
      </ol>
      {data.total > 10 && (
        <div className="check-actions">
          <Action disabled={page === 1} onClick={() => setPage(page - 1)}>
            Newer checks
          </Action>
          <Action
            disabled={page * 10 >= data.total}
            onClick={() => setPage(page + 1)}
          >
            Older checks
          </Action>
        </div>
      )}
    </section>
  );
}
