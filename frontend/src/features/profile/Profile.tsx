import { Sticker } from "../../components/Sticker";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCheck,
  MapPin,
  Check,
  ClipboardList,
  Flag,
  LogOut,
  ArrowLeftRight,
  Pencil,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  profileEdit,
  type Account,
  type ActivityFilter,
  type Contribution,
  type Impact,
} from "@accessplus/shared";
import { Action, Feedback, NextLink } from "../../components/Controls";
import { useAccount, useAccountChange } from "../auth/session";
import { authApi } from "../../services/api/authApi";
import { userApi } from "../../services/api/userApi";
import { ReportFeed } from "../reports/Feed";
import { useContributions } from "./queries";
import "./profile.css";

const labels = {
  created: ["Submitted a report", ClipboardList],
  edited: ["Edited a report", Pencil],
  verify: ["Confirmed an observation", Check],
  dispute: ["Disputed an observation", ArrowLeftRight],
  resolve: ["Reported a barrier cleared", Flag],
  resolved: ["Community confirmed resolution", CheckCheck],
} as const;
const sections = {
  reports: "My reports",
  all: "All activity",
  checks: "My checks",
  resolved: "Resolved",
};
type Section = keyof typeof sections;

function Identity({ user }: { user: Account }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [validation, setValidation] = useState("");
  const edit = useAccountChange(userApi.rename);
  const logout = useAccountChange(authApi.logout);
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  function submit(e: FormEvent) {
    e.preventDefault();
    const value = profileEdit.safeParse({ name: input.current?.value });
    if (!value.success) {
      setValidation(value.error.issues[0]?.message ?? "Check your name.");
      input.current?.focus();
      return;
    }
    setValidation("");
    edit.mutate(value.data.name, { onSuccess: () => dialog.current?.close() });
  }
  return (
    <>
      <div className="identity-strip">
        <span className="monogram" aria-hidden="true">
          {initials}
          <Sticker kind="star" />
        </span>
        <div className="identity-copy">
          <div className="eyebrow">
            {user.role === "admin" ? "Administrator" : "Community member"}
          </div>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
        </div>
        <div className="identity-actions">
          <Action
            aria-haspopup="dialog"
            onClick={() => {
              edit.reset();
              setValidation("");
              if (input.current) input.current.value = user.name;
              dialog.current?.showModal();
              input.current?.select();
            }}
          >
            <Pencil />
            Edit profile
          </Action>
          <Action onClick={() => logout.mutate()} disabled={logout.isPending}>
            <LogOut />
            {logout.isPending ? "Signing out…" : "Sign out"}
          </Action>
        </div>
      </div>
      {edit.isSuccess && <Feedback>Profile updated.</Feedback>}
      {logout.error && <Feedback error>{logout.error.message}</Feedback>}
      <dialog
        ref={dialog}
        aria-labelledby="edit-title"
        onCancel={(e) => {
          if (edit.isPending) e.preventDefault();
        }}
      >
        <div className="section-head">
          <h2 id="edit-title">Edit profile</h2>
          <Action
            className="icon"
            aria-label="Close profile editor"
            disabled={edit.isPending}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Action>
        </div>
        <form onSubmit={submit}>
          <p>
            This name appears publicly on reports you submit or edit. Existing
            reports keep their published name until edited.
          </p>
          <label htmlFor="profile-name">Display name</label>
          <div className="field">
            <input
              ref={input}
              id="profile-name"
              autoComplete="name"
              maxLength={80}
              required
              aria-invalid={!!validation}
              disabled={edit.isPending}
            />
          </div>
          {(validation || edit.error) && (
            <Feedback error>{validation || edit.error?.message}</Feedback>
          )}
          <Action type="submit" className="primary" disabled={edit.isPending}>
            {edit.isPending ? "Saving…" : "Save changes"}
          </Action>
        </form>
      </dialog>
    </>
  );
}

function Totals({ impact }: { impact: Impact }) {
  return (
    <dl className="impact" aria-label="Contribution totals">
      {(
        [
          ["Reports filed", ClipboardList, impact.reports],
          ["Checks made", CheckCheck, impact.checks],
          ["Issues resolved", Flag, impact.resolved],
          ["Places covered", MapPin, impact.places],
        ] as const
      ).map(([label, Icon, value]) => (
        <div key={label}>
          <dt>
            <Icon aria-hidden="true" />
            {label}
          </dt>
          <dd key={value}>{value.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
}
function Reputation({ impact }: { impact: Impact }) {
  return (
    <aside className="standing" aria-label="Reputation and impact">
      <h2>
        <ShieldCheck />
        Reputation
      </h2>
      <p className="standing-score">
        <strong>{impact.reputation}</strong> / 10
      </p>
      <div className="standing-scale" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={i < impact.reputation ? "earned" : ""} />
        ))}
      </div>
      <p>
        Each open report with a current confirmation and no disputes adds one
        point. Points can change as evidence expires or issues close.
      </p>
      <Link className="more" to="/guide#evidence">
        How evidence is weighed <ArrowUpRight />
      </Link>
      <h3>Checks you made</h3>
      <dl>
        {(
          [
            ["Confirmations", impact.confirmations],
            ["Disputes", impact.disputes],
            ["Clearance checks", impact.clearances],
          ] as const
        ).map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <p>
        Resolved issues count barriers you reported that two other visitors
        later confirmed were clear.
      </p>
      <p className="member-date">
        Member since{" "}
        <time dateTime={impact.joinedAt}>
          {new Date(impact.joinedAt).toLocaleDateString(undefined, {
            month: "long",
            year: "numeric",
          })}
        </time>
      </p>
    </aside>
  );
}
function Activity({ items }: { items: Contribution[] }) {
  return (
    <ol className="activity-log">
      {items.map((item) => {
        const [text, Icon] = labels[item.kind];
        return (
          <li key={item.kind + item.id}>
            <Link to={"/reports/" + item.reportId}>
              <Icon />
              <div>
                <time dateTime={item.at}>
                  {new Date(item.at).toLocaleString()}
                </time>
                <h3>{text}</h3>
                <p>
                  {item.demo ? "Demo · " : ""}
                  {item.facilityName} · {item.feature}
                </p>
                <span>
                  Rev {item.revision} ·{" "}
                  {item.kind === "resolved"
                    ? "Resolved"
                    : "Reported condition · " + item.condition}
                </span>
              </div>
              <ArrowUpRight />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
function Contributions({ user }: { user: Account }) {
  const [section, select] = useState<Section>("reports");
  const [page, setPage] = useState(1);
  const filter: ActivityFilter = section === "reports" ? "all" : section;
  const { data, error, refetch, isPlaceholderData } = useContributions(
    user.id,
    filter,
    page,
  );
  return (
    <>
      {data && <Totals impact={data.data.impact} />}
      <div className="profile-body">
        <div className="journal">
          <div className="journal-head">
            <h2>Contributions</h2>
            <Link className="action primary" to="/report">
              <Plus />
              Add report
            </Link>
          </div>
          <div
            className="journal-filters"
            role="group"
            aria-label="Contribution filters"
          >
            {(Object.keys(sections) as Section[]).map((key) => (
              <Action
                key={key}
                aria-pressed={section === key}
                onClick={() => {
                  select(key);
                  setPage(1);
                }}
              >
                {sections[key]}
              </Action>
            ))}
          </div>
          {error ? (
            <>
              <Feedback error>{error.message}</Feedback>
              <Action onClick={() => void refetch()}>Retry activity</Action>
            </>
          ) : !data || isPlaceholderData ? (
            <Feedback>Loading contributions…</Feedback>
          ) : null}
          {section === "reports" ? (
            <ReportFeed embedded filters={{ mine: true }} title="My reports" />
          ) : (
            data &&
            !isPlaceholderData && (
              <>
                {!data.data.activity.length ? (
                  <Feedback>
                    {section === "resolved"
                      ? "None of your reported barriers have been marked resolved yet."
                      : section === "checks"
                        ? "You haven’t checked a report yet."
                        : "Your reports and checks will appear here."}
                  </Feedback>
                ) : (
                  <Activity items={data.data.activity} />
                )}
                {section === "checks" && !data.data.activity.length && (
                  <NextLink to="/reports">Browse community reports</NextLink>
                )}
                {data.meta.totalPages > 1 && (
                  <div className="section-head">
                    <Action
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous
                    </Action>
                    <span aria-live="polite">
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
            )
          )}
        </div>
        {data && <Reputation impact={data.data.impact} />}
      </div>
    </>
  );
}
export function Profile() {
  const user = useAccount().data;
  if (!user) return null;
  return (
    <section className="wrap profile" key={user.id}>
      <Identity user={user} />
      {user.role === "admin" && (
        <div className="flex flex-wrap gap-6">
          <NextLink to="/admin">Administration</NextLink>
          <NextLink to="/admin/users">User directory</NextLink>
        </div>
      )}
      <Contributions user={user} />
    </section>
  );
}
