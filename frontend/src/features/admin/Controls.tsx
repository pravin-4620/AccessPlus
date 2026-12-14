import { useState, useRef, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Action, Feedback, SearchField } from "../../components/Controls";
import type { Decision } from "../../services/api/adminApi";
import { useDecision } from "./queries";

export function useFilters() {
  const [params, set] = useSearchParams();
  const page = Number(params.get("page")) || 1;
  const q = params.get("q") ?? "";
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    set(next);
  }
  const pager = (total: number) =>
    total > 1 || page > 1 ? (
      <div className="ops-pager">
        <Action
          disabled={page <= 1}
          onClick={() => update("page", String(page - 1))}
        >
          Previous
        </Action>
        <span aria-live="polite">
          Page {page} of {Math.max(1, total)}
        </span>
        <Action
          disabled={page >= total}
          onClick={() => update("page", String(page + 1))}
        >
          Next
        </Action>
      </div>
    ) : null;
  const search = (label: string) => (
    <form
      className="ops-search"
      onSubmit={(e) => {
        e.preventDefault();
        update("q", String(new FormData(e.currentTarget).get("q")).trim());
      }}
    >
      <SearchField
        key={q}
        label={label}
        placeholder={label}
        defaultValue={q}
        name="q"
        maxLength={100}
      />
      <Action type="submit">Search</Action>
      {q && <Action onClick={() => update("q", "")}>Clear</Action>}
    </form>
  );
  return { page, q, params, update, pager, search };
}

export function Results<T>({
  query,
  children,
}: {
  query: {
    data: T | undefined;
    error: Error | null;
    refetch: () => Promise<unknown>;
  };
  children: (items: T) => ReactNode;
}) {
  if (query.error)
    return (
      <>
        <Feedback error>{query.error.message}</Feedback>
        <Action onClick={() => void query.refetch()}>Retry</Action>
      </>
    );
  if (!query.data) return <Feedback>Loading records…</Feedback>;
  return children(query.data);
}

type Prompt = {
  title: string;
  detail: string;
  make: (reason: string) => Decision;
};
export function useReview() {
  const ref = useRef<HTMLDialogElement>(null);
  const [prompt, setPrompt] = useState<Prompt>();
  const [done, setDone] = useState("");
  const mutation = useDecision();
  function ask(next: Prompt) {
    mutation.reset();
    setDone("");
    setPrompt(next);
    ref.current?.querySelector("form")?.reset();
    ref.current?.showModal();
    ref.current?.querySelector("textarea")?.focus();
  }
  const controls = (
    <>
      {done && <Feedback>{done}</Feedback>}
      <dialog
        className="ops-dialog"
        aria-labelledby="decision-title"
        ref={ref}
        onCancel={(e) => {
          if (mutation.isPending) e.preventDefault();
        }}
      >
        <h2 id="decision-title">{prompt?.title}</h2>
        <p>{prompt?.detail}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!prompt) return;
            const reason = String(
              new FormData(e.currentTarget).get("reason"),
            ).trim();
            mutation.mutate(prompt.make(reason), {
              onSuccess: (message) => {
                ref.current?.close();
                setDone(message + ".");
              },
            });
          }}
        >
          <label>
            Reason for audit log
            <textarea
              name="reason"
              minLength={5}
              maxLength={400}
              required
              rows={4}
              placeholder="Explain the decision in at least 5 characters."
            />
          </label>
          {mutation.error && (
            <Feedback error>{mutation.error.message}</Feedback>
          )}
          <div className="ops-actions">
            <Action
              disabled={mutation.isPending}
              onClick={() => ref.current?.close()}
            >
              Cancel
            </Action>
            <Action
              type="submit"
              disabled={mutation.isPending}
              className="primary"
            >
              {mutation.isPending ? "Saving…" : "Confirm decision"}
            </Action>
          </div>
        </form>
      </dialog>
    </>
  );
  return { ask, controls };
}
