import { Poster } from "../components/Sticker";
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { signals, StatusMark } from "../components/Status";
import { Action, Feedback, SearchField } from "../components/Controls";
export function Guide() {
  const [term, setTerm] = useState("");
  const matches = signals.filter((s) =>
    [s.title, s.summary, s.detail]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  return (
    <section className="wrap article">
      <Poster kind="journal">
        <div className="eyebrow">
          <BookOpen />
          Field guide
        </div>
        <h1>Status guide</h1>
      </Poster>
      <p>
        Access can vary by entrance, floor, or feature. Here’s what each status
        means for your visit.
      </p>
      <SearchField
        label="Search statuses and examples"
        placeholder="Search guide"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <Feedback>
        {matches.length
          ? matches.length + " of " + signals.length + " statuses"
          : "No matching statuses. Try “ramp” or “elevator”."}
      </Feedback>
      {!matches.length && (
        <Action onClick={() => setTerm("")}>Clear search</Action>
      )}
      {matches.map((signal) => (
        <article tabIndex={-1} key={signal.id} id={signal.id}>
          <StatusMark signal={signal} />
          <div>
            <h2>{signal.title}</h2>
            <p>{signal.detail}</p>
          </div>
        </article>
      ))}
      <section id="evidence" tabIndex={-1}>
        <h2>How evidence is weighed</h2>
        <p>
          Each observation loses half its weight every 48 hours. After four days
          without new evidence, it becomes stale. Photos and a history of
          confirmed reports add weight. Independent confirmations add support,
          while disputes reduce it.
        </p>
        <p>
          Access needs an independent confirmation and at least 45 out of 100
          points to count as verified. A single barrier report can trigger a
          warning. Conflicting reports about the same feature trigger a dispute.
        </p>
        <p>
          Two different visitors must confirm a barrier has cleared within 24
          hours, after the last confirmation of the barrier. Resolved issues
          stay in the history. Check the features you need before travelling.
        </p>
      </section>
    </section>
  );
}
