import { Poster } from "../../components/Sticker";
import { useState, useRef, useEffect, type FormEvent } from "react";
import { Link, useSearchParams, useParams } from "react-router-dom";
import { ArrowRight, Camera, Check, MapPin, Search } from "lucide-react";
import {
  observations,
  reportFeatures,
  maxPhotoBytes,
  photoTypes,
  type Facility,
  type Report,
} from "@accessplus/shared";
import { useAccount } from "../auth/session";
import { Action, Feedback, SearchField } from "../../components/Controls";
import { useFacility, useFacilities } from "../facilities/queries";
import { CityMap } from "../facilities/CityMap";
import { useReport, useSubmitReport } from "./queries";
import { RequestError } from "../../services/http";

function FacilityChoice({ pick }: { pick: (id: string) => void }) {
  const [q, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useFacilities({ q, page });
  return (
    <section className="wrap article choice">
      <Poster kind="map">
        <div className="eyebrow">
          <MapPin />
          New report
        </div>
        <h1>Choose a place</h1>
      </Poster>
      <form
        className="find"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(String(new FormData(e.currentTarget).get("q")).trim());
        }}
      >
        <SearchField name="q" label="Facility or address" maxLength={100} />
        <Action
          type="submit"
          aria-label="Search facilities"
          className="primary"
        >
          <Search />
        </Action>
      </form>
      {error ? (
        <>
          <Feedback error>{error.message}</Feedback>
          <Action onClick={() => void refetch()}>Retry</Action>
        </>
      ) : !data ? (
        <Feedback>Finding places…</Feedback>
      ) : (
        <>
          <Feedback>
            {data.meta.total
              ? data.meta.total + " places"
              : "No matches. Try another name or street."}
          </Feedback>
          {data.data.map((p) => (
            <button key={p.id} onClick={() => pick(p.id)}>
              <span>
                <strong>{p.name}</strong>
                {p.demo ? " · Demo" : ""}
                <br />
                {p.address}
              </span>
              <ArrowRight />
            </button>
          ))}
          {data.meta.totalPages > 1 && (
            <div className="section-head">
              <Action disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </Action>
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
function localTime(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function Preview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    image.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt="Selected photo preview" />;
}
function Form({
  place,
  previous,
  change,
}: {
  place: Facility;
  previous?: Report;
  change: () => void;
}) {
  // Keep the revision that populated this draft even after a background refetch.
  const reporter = useAccount().data;
  const [original] = useState(previous);
  const [submissionId] = useState(() => crypto.randomUUID());
  const [photo, setPhoto] = useState<File>();
  const [remove, setRemove] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [when] = useState(() =>
    localTime(original ? new Date(original.observedAt) : new Date()),
  );
  const [x, y] = (original ?? place).location.coordinates;
  const input = useRef<HTMLInputElement>(null);
  const save = useSubmitReport();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  function chooseFile(file?: File) {
    setMessage("");
    if (
      file &&
      (!photoTypes.includes(file.type) || file.size > maxPhotoBytes)
    ) {
      setMessage("Choose a JPEG, PNG or WebP file up to 5 MB.");
      input.current!.value = "";
      setPhoto(undefined);
      return;
    }
    setPhoto(file);
    if (file) setRemove(false);
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (save.isPending) return;
    const data = new FormData(e.currentTarget);
    const time = String(data.get("observedAt"));
    const date = new Date(time);
    if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now() + 60000)
      return setMessage("Choose a valid observation time in the past.");
    const observation = {
      feature: data.get("feature") as Report["feature"],
      condition: data.get("condition") as Report["condition"],
      description: String(data.get("description")).trim(),
      observedAt:
        original && time === when ? original.observedAt : date.toISOString(),
    };
    if (observation.description.length < 10)
      return setMessage("Describe the observation in at least 10 characters.");
    setMessage("");
    setProgress(0);
    save.mutate({
      id: original?.id,
      photo,
      progress: setProgress,
      input: original
        ? { ...observation, revision: original.revision, removePhoto: remove }
        : {
            ...observation,
            location: place.location,
            facilityId: place.id,
            submissionId,
          },
    });
  }
  return (
    <section className="wrap composer">
      <div className="eyebrow">
        <MapPin />
        {place.demo ? "Demo place · " : ""}Community observation
      </div>
      <h1 tabIndex={-1} ref={heading}>
        {original ? "Edit report" : "Add a report"}
      </h1>
      <div className="draft-grid">
        <aside aria-label="Selected facility">
          <div className="cart-holder">
            <CityMap
              places={[place]}
              view={{ lat: y, lng: x, zoom: 16 }}
              compact
            />
          </div>
          <h2>{place.name}</h2>
          <p>{place.address}</p>
          <p className="report-meta">
            {y.toFixed(5)}, {x.toFixed(5)}
          </p>
          {!original && (
            <Action disabled={save.isPending} onClick={change}>
              Change place
            </Action>
          )}
        </aside>
        <form
          onSubmit={submit}
          onChangeCapture={() => {
            if (save.isError) save.reset();
            setMessage("");
          }}
        >
          <fieldset disabled={save.isPending}>
            <legend>What did you find?</legend>
            <label>
              Accessibility feature
              <select
                name="feature"
                defaultValue={original?.feature ?? ""}
                required
              >
                <option disabled value="">
                  Choose a feature
                </option>
                {reportFeatures.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <fieldset className="conditions">
              <legend>Condition</legend>
              {observations.map((value, i) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="condition"
                    required
                    value={value}
                    defaultChecked={original?.condition === value}
                  />
                  <span className={["blocked", "partial", "verified"][i]}>
                    {value}
                  </span>
                </label>
              ))}
            </fieldset>
            <label>
              What did you observe?
              <textarea
                name="description"
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                defaultValue={original?.description}
                placeholder="Describe the entrance, floor or route and what you saw."
              />
            </label>
            <label>
              When did you observe it?
              <input
                type="datetime-local"
                name="observedAt"
                required
                defaultValue={when}
              />
            </label>
            <div className="evidence">
              <label>
                <Camera />
                Photo (optional)
                <input
                  ref={input}
                  type="file"
                  accept={photoTypes.join(",")}
                  aria-describedby="photo-help"
                  onChange={(e) => chooseFile(e.target.files?.[0])}
                />
              </label>
              <p id="photo-help">
                JPEG, PNG or WebP up to 5 MB. Photos are public. Avoid faces and
                personal details.
              </p>
              {photo ? (
                <>
                  <Preview file={photo} />
                  <Action
                    onClick={() => {
                      input.current!.value = "";
                      chooseFile();
                      save.reset();
                    }}
                  >
                    Remove selection
                  </Action>
                </>
              ) : (
                original?.photoUrl && (
                  <>
                    <img
                      src={original.photoUrl}
                      alt="Current report evidence"
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={remove}
                        onChange={(e) => setRemove(e.target.checked)}
                      />
                      Remove existing photo
                    </label>
                  </>
                )
              )}
            </div>
            <p>
              Your display name{" "}
              <strong>
                <bdi>{reporter?.name}</bdi>
              </strong>{" "}
              will be public with this report. You can choose a nickname in your
              profile before posting.
            </p>
            <label className="confirm">
              <input type="checkbox" required />I confirm this location and
              observation are correct.
            </label>
            {save.isPending && photo && (
              <Feedback>
                {progress < 100
                  ? "Uploading photo · " + progress + "%"
                  : "Processing photo…"}
              </Feedback>
            )}
            {(message || save.error) && (
              <Feedback error>
                {message || save.error?.message}
                {save.error instanceof RequestError &&
                  save.error.code === "STALE_REVISION" && (
                    <Link className="more" to={"/reports/" + original?.id}>
                      View latest report
                    </Link>
                  )}
              </Feedback>
            )}
            <div className="section-head">
              <Action className="primary" type="submit">
                {save.isPending
                  ? "Saving…"
                  : original
                    ? "Save changes"
                    : "Submit report"}
                <Check />
              </Action>
              {!save.isPending && (
                <Link
                  className="more"
                  to={
                    original
                      ? "/reports/" + original.id
                      : "/facilities/" + place.id
                  }
                >
                  Cancel
                </Link>
              )}
            </div>
          </fieldset>
        </form>
      </div>
    </section>
  );
}
export default function Composer() {
  const { id = "" } = useParams();
  const [url, write] = useSearchParams();
  const report = useReport(id);
  const facilityId = id ? report.data?.facilityId : url.get("facility");
  const place = useFacility(facilityId ?? "");
  const account = useAccount().data;
  const error = report.error || place.error;
  if (!id && !facilityId)
    return <FacilityChoice pick={(facility) => write({ facility })} />;
  if (error)
    return (
      <section className="wrap article">
        <h1>Report unavailable</h1>
        <Feedback error>{error.message}</Feedback>
        <Link to="/reports">Back to reports</Link>
      </section>
    );
  if (report.data?.assessment?.resolved)
    return (
      <section className="wrap article">
        <h1>This report has been resolved.</h1>
        <Link to={"/reports/" + id}>View report</Link>
      </section>
    );
  if (report.data && account?.id !== report.data.authorId)
    return (
      <section className="wrap article">
        <h1>Only the author can edit this report.</h1>
        <Link to={"/reports/" + id}>View report</Link>
      </section>
    );
  if (!place.data || !account) return <Feedback>Loading report form…</Feedback>;
  return (
    <Form
      key={account.id + place.data.id + id}
      place={place.data}
      previous={report.data}
      change={() => write({})}
    />
  );
}
