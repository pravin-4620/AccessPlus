import { Sticker } from "../../components/Sticker";
import { useCallback, useState, useRef } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { categories, features, type Facility } from "@accessplus/shared";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Action, Feedback, SearchField } from "../../components/Controls";
import { signals, StatusMark } from "../../components/Status";
import { facilityApi } from "../../services/api/facilityApi";
import { useAccount } from "../auth/session";
import { CityMap, chennai, type Extent, type View } from "./CityMap";
import { statusOf, useFacilities } from "./queries";

function ReportPeek({ place }: { place: Facility }) {
  const item = place.latestReport;
  if (!item) return null;
  const state = item.resolvedAt
    ? "Resolved"
    : item.stale
      ? "Stale observation"
      : item.clear
        ? "Clearance pending · 1/2"
        : item.condition;
  return (
    <Link className="report-peek" to={"/reports/" + item.id}>
      <b>
        {item.feature} · {state}
      </b>
      <span>
        Reported by <bdi>{item.reporterName ?? "Community member"}</bdi>
      </span>
      <span className="line-clamp-2 peek-description">{item.description}</span>
      <span className="peek-footer">
        <time dateTime={item.observedAt}>
          {new Date(item.observedAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </time>
        <b>{item.resolvedAt ? "View report" : "Check report"} ↗</b>
      </span>
    </Link>
  );
}

const empty: Facility[] = [];
const filters = {
  category: "Category",
  feature: "Listed feature",
  status: "Access status",
};
type Filter = keyof typeof filters;
function LocationPicker({
  label,
  choose,
}: {
  label: string;
  choose: (v: View, label: string, near: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useMutation({ mutationFn: facilityApi.areas, retry: false });
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  function pick(view: View, name: string, near = false) {
    dialog.current?.close();
    choose(view, name, near);
  }
  function locate() {
    if (!navigator.geolocation)
      return setError("Location is unavailable on this device.");
    setWaiting(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setWaiting(false);
        if (dialog.current?.open)
          pick(
            { lat: coords.latitude, lng: coords.longitude, zoom: 14 },
            "Near me",
            true,
          );
      },
      () => {
        setWaiting(false);
        setError(
          "Could not access your location. Check browser permissions or search for an area.",
        );
      },
      { timeout: 10000 },
    );
  }
  return (
    <>
      <Action
        className="area-trigger"
        onClick={() => {
          setError("");
          search.reset();
          dialog.current?.showModal();
        }}
      >
        <MapPin />
        {label}
        <ChevronDown />
      </Action>
      <dialog ref={dialog} aria-labelledby="choose-area" className="pick-area">
        <div className="flex items-center justify-between">
          <h2 id="choose-area">Choose an area</h2>
          <Action
            className="icon"
            aria-label="Close area search"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Action>
        </div>
        <Action disabled={waiting} onClick={locate}>
          <LocateFixed />
          {waiting ? "Locating…" : "Use my location"}
        </Action>
        {error && <Feedback error>{error}</Feedback>}
        <form
          className="area-form"
          onSubmit={(e) => {
            e.preventDefault();
            search.mutate(
              String(new FormData(e.currentTarget).get("area")).trim(),
            );
          }}
        >
          <SearchField
            name="area"
            label="City or neighbourhood"
            required
            minLength={3}
            maxLength={100}
          />
          <Action
            className="primary"
            disabled={search.isPending}
            aria-label="Find area"
            type="submit"
          >
            <ArrowRight />
          </Action>
        </form>
        <p>
          Area searches use{" "}
          <a href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>{" "}
          via Nominatim.
        </p>
        {search.isPending && <Feedback>Looking up areas…</Feedback>}
        {search.error && <Feedback error>{search.error.message}</Feedback>}
        {search.data?.length === 0 && <Feedback>No areas found.</Feedback>}
        {search.data?.map((area, i) => (
          <Action
            key={i}
            onClick={() =>
              pick(
                { ...area, zoom: 14 },
                area.label.split(",")[0]!.slice(0, 32),
              )
            }
          >
            {area.label}
          </Action>
        ))}
        <Action onClick={() => pick(chennai, "Chennai")}>
          Return to Chennai
        </Action>
      </dialog>
    </>
  );
}
export default function Explore() {
  const [url, write] = useSearchParams();
  const { state } = useLocation();
  const [reset, setReset] = useState(0);
  const [initialZoom] = useState(() => (window.innerWidth >= 1200 ? 14 : 13));
  const near = !!state?.near;
  const mapQuery = url.get("map");
  const [lat = NaN, lng = NaN, zoom = NaN] = (mapQuery ?? "")
    .split(",")
    .map(Number);
  const view: View = near
    ? state.near
    : Number.isFinite(lat) &&
        Math.abs(lat) < 85 &&
        Math.abs(lng) <= 180 &&
        Number.isInteger(zoom) &&
        zoom >= 4 &&
        zoom <= 19
      ? { lat, lng, zoom }
      : { ...chennai, zoom: initialZoom };
  const area = near
    ? "Near me"
    : url.get("area") || (mapQuery ? "Map area" : "Chennai");
  const [text, setText] = useState(url.get("q") ?? "");
  const from = { from: "/explore?" + url, searchState: state };

  const [extent, setExtent] = useState<Extent>();
  const [applied, setApplied] = useState<Extent>();
  const [chosen, select] = useState(url.get("place") ?? "");
  const [show, setShow] = useState(
    !!(url.get("status") || url.get("category") || url.get("feature")),
  );
  const admin = useAccount().data?.role === "admin";
  const onMove = useCallback((next: Extent) => {
    setExtent(next);
    setApplied((old) => old ?? next);
  }, []);
  const choose = useCallback((item: Facility) => {
    select(item.id);
    if (window.innerWidth > 800)
      document
        .getElementById("row-" + item.id)
        ?.scrollIntoView({ block: "nearest" });
  }, []);
  const params = {
    q: url.get("q") || undefined,
    category: url.get("category") || undefined,
    feature: url.get("feature") || undefined,
    status: url.get("status") || undefined,
  };
  const count = [params.feature, params.category, params.status].filter(
    Boolean,
  ).length;
  const page = Number(url.get("page") || 1);
  const radius =
    [1000, 3000, 5000, 10000, 25000].find(
      (n) => String(n) === url.get("radius"),
    ) ?? 3000;
  const result = useFacilities(
    {
      ...params,
      page,
      ...(near
        ? { lat: view.lat, lng: view.lng, radius }
        : { bbox: applied?.bbox }),
    },
    !!applied || near,
    15000,
  );
  const items = result.data?.data ?? empty;
  const selected = items.find((p) => p.id === chosen);
  const meta = result.data?.meta;
  const resetPage = (key: string, value: string) => {
    // Read the current URL even if React is still rendering a previous navigation.
    const next = new URLSearchParams(window.location.search);
    next.delete("page");
    next.delete("place");
    if (value) next.set(key, value);
    else next.delete(key);
    write(next, { replace: true, state });
    select("");
  };
  function relocate(v: View, label: string, useRadius: boolean) {
    const next = new URLSearchParams();
    if (!useRadius && v !== chennai) {
      next.set("map", [v.lat, v.lng, v.zoom].join(","));
      next.set("area", label);
    }
    setText("");
    setReset((n) => n + 1);
    setExtent(undefined);

    setApplied(undefined);
    select("");
    write(next, { replace: true, state: useRadius ? { near: v } : null });
  }
  const searchHere = () => {
    if (!extent) return;
    setApplied(extent);
    const next = new URLSearchParams(window.location.search);
    for (const k of ["area", "radius", "page"]) next.delete(k);
    next.set("map", [extent.lat, extent.lng, extent.zoom].join(","));
    write(next, { replace: true });
    select("");
  };
  return (
    <div className="explorer">
      <section className="search-tools">
        <div className="section-head">
          <h1>
            Explore
            <Sticker kind="map" />
          </h1>
          <LocationPicker label={area} choose={relocate} />
        </div>
        <form
          className="find"
          onSubmit={(e) => {
            e.preventDefault();
            resetPage(
              "q",
              String(new FormData(e.currentTarget).get("place")).trim(),
            );
          }}
        >
          <SearchField
            label="Search places in this area"
            placeholder="Search places"
            name="place"
            maxLength={100}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!e.target.value && params.q) resetPage("q", "");
            }}
          />
          <Action
            className="primary"
            aria-label="Search facilities"
            type="submit"
          >
            <Search />
          </Action>
        </form>
        <div className="filter-line">
          <Action
            aria-expanded={show}
            aria-controls="filter-options"
            onClick={() => setShow(!show)}
          >
            <SlidersHorizontal />
            Filters{count ? " · " + count : ""}
          </Action>
          {near && (
            <select
              aria-label="Search radius"
              value={radius}
              onChange={(e) => resetPage("radius", e.target.value)}
            >
              {[1, 3, 5, 10, 25].map((n) => (
                <option value={n * 1000} key={n}>
                  {n} km
                </option>
              ))}
            </select>
          )}
          {!!(count || params.q || page > 1) && (
            <Action
              onClick={() => {
                const next = new URLSearchParams(window.location.search);
                for (const k of ["q", "category", "status", "feature", "page"])
                  next.delete(k);
                write(next, { replace: true, state });
                setText("");
                select("");
              }}
            >
              Reset
            </Action>
          )}
          {admin && <Link to="/admin/facilities/new">Add place</Link>}
        </div>
        <div
          className="quick-status"
          role="group"
          aria-label="Quick accessibility filters"
        >
          {signals.slice(0, 3).map((signal, i) => (
            <button
              type="button"
              key={signal.id}
              className={signal.id}
              aria-label={signal.title}
              aria-pressed={params.status === signal.id}
              onClick={() =>
                resetPage(
                  "status",
                  params.status === signal.id ? "" : signal.id,
                )
              }
            >
              <signal.icon aria-hidden="true" strokeWidth={3} />
              {["Verified", "Partial", "Blocked"][i]}
            </button>
          ))}
        </div>
        <div hidden={!show} id="filter-options">
          {(Object.keys(filters) as Filter[]).map((key) => (
            <label key={key}>
              {filters[key]}
              <select
                value={params[key] ?? ""}
                onChange={(e) => resetPage(key, e.target.value)}
              >
                <option value="">All</option>
                {key === "status"
                  ? signals.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))
                  : (key === "category" ? categories : features).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
              </select>
            </label>
          ))}
        </div>
      </section>
      <section className="explore-map" aria-label="Map view">
        <CityMap
          key={reset}
          places={items}
          selected={chosen}
          onSelect={choose}
          onMove={onMove}
          view={view}
          near={near ? radius : undefined}
        />
        {extent && (near || applied?.bbox !== extent.bbox) && (
          <Action className="search-here" onClick={searchHere}>
            Search this area
          </Action>
        )}
        {selected && (
          <div className="map-selection">
            <Link to={"/facilities/" + selected.id} state={from}>
              <StatusMark signal={statusOf(selected)} />
              <div>
                <strong>{selected.name}</strong>
                <p>
                  {statusOf(selected).title}
                  {selected.demo ? " · Demo" : ""}
                </p>
              </div>
              <ArrowRight />
            </Link>
            <Action
              className="icon"
              aria-label="Close selection"
              onClick={() => select("")}
            >
              <X />
            </Action>
            <ReportPeek place={selected} />
          </div>
        )}
      </section>
      <section className="results" aria-label="Facility results">
        <div className="result-summary" role="status">
          {result.isPending
            ? "Finding places…"
            : meta
              ? meta.total + " " + (meta.total === 1 ? "place" : "places")
              : "Search failed"}
          {items.some((p) => p.demo) && (
            <span>Demo data · fictional places</span>
          )}
        </div>
        {result.error && (
          <>
            <Feedback error>{result.error.message}</Feedback>
            <Action onClick={() => void result.refetch()}>Try again</Action>
          </>
        )}
        {meta && !items.length && (
          <div className="no-places">
            <h2>No matching places</h2>
            <p>Try another search, adjust filters or move the map.</p>
            <Action onClick={() => relocate(chennai, "Chennai", false)}>
              Reset to Chennai
            </Action>
          </div>
        )}
        <ul>
          {items.map((p) => (
            <li
              id={"row-" + p.id}
              key={p.id}
              className={chosen === p.id ? "highlight" : ""}
            >
              <button
                aria-pressed={chosen === p.id}
                onClick={() => {
                  select(p.id);
                  if (window.innerWidth <= 800)
                    document
                      .querySelector(".explore-map")
                      ?.scrollIntoView({ block: "center" });
                }}
              >
                <span className="place-type">
                  {p.category}
                  {p.distance !== undefined
                    ? " · " +
                      (p.distance < 1000
                        ? Math.round(p.distance) + " m"
                        : (p.distance / 1000).toFixed(1) + " km")
                    : ""}
                </span>
                <strong>{p.name}</strong>
                <span className="place-status">
                  <StatusMark signal={statusOf(p)} />
                  {statusOf(p).title}
                  {p.demo ? " · Demo" : ""}
                </span>
              </button>
              <Link
                aria-label={"Details for " + p.name}
                state={from}
                to={"/facilities/" + p.id}
              >
                <ChevronRight />
              </Link>
              <ReportPeek place={p} />
            </li>
          ))}
        </ul>
        {meta && meta.totalPages > 1 && (
          <div className="section-head">
            <Action
              disabled={page === 1}
              onClick={() => resetPage("page", String(page - 1))}
            >
              Previous
            </Action>
            {page}/{meta.totalPages}
            <Action
              disabled={page >= meta.totalPages}
              onClick={() => resetPage("page", String(page + 1))}
            >
              Next
            </Action>
          </div>
        )}
      </section>
    </div>
  );
}
