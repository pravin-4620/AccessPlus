import { Sticker } from "../../components/Sticker";
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  ClipboardList,
  Clock,
  MessagesSquare,
  EyeOff,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Analytics } from "@accessplus/shared";
import { adminApi } from "../../services/api/adminApi";
import { Feedback } from "../../components/Controls";
import { useAdminData } from "./queries";
import { Results } from "./Controls";

function Distribution({ locations }: { locations: Analytics["locations"] }) {
  const panel = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const container = panel.current!;
    const map = L.map(container, {
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
    });
    const points = locations.map((place) => {
      const [lng, lat] = place.location.coordinates;
      const point = L.latLng(lat, lng);
      const title = place.name + " · " + place.count + " open";
      L.marker(point, {
        title,
        alt: title,
        icon: L.divIcon({
          className: "ops-marker",
          html: String(place.count),
          iconSize: [42, 42],
        }),
      })
        .addTo(map)
        .on("click", () => navigate("/facilities/" + place.id));
      return point;
    });
    map.fitBounds(L.latLngBounds(points), {
      padding: [36, 36],
      maxZoom: 15,
      animate: false,
    });
    L.tileLayer(
      import.meta.env.VITE_TILE_URL ||
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        noWrap: true,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    )
      .on("tileerror", () => setFailed(true))
      .addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resize.observe(container);
    return () => {
      resize.disconnect();
      map.remove();
    };
  }, [locations, navigate]);
  return (
    <>
      <div
        className="map-canvas ops-map"
        role="region"
        aria-label="Open issues by facility"
        ref={panel}
      />
      {failed && (
        <p role="status">
          Some map tiles are unavailable. All mapped places are listed below.
        </p>
      )}
      <ol className="ops-places">
        {locations.map((place) => (
          <li key={place.id}>
            <Link to={"/facilities/" + place.id}>
              {place.demo ? "Demo · " : ""}
              {place.name}
              <ArrowUpRight />
            </Link>
            <b>{place.count} open</b>
          </li>
        ))}
      </ol>
    </>
  );
}
function Figures({ data }: { data: Analytics }) {
  const rate = data.barriers
    ? Math.round((data.resolved / data.barriers) * 100)
    : null;
  return (
    <>
      {data.demo > 0 && (
        <p className="ops-sample">
          Includes {data.demo} reports on fictional demo facilities.
        </p>
      )}
      <dl className="ops-band">
        {(
          [
            ["Reports filed", ClipboardList, data.total],
            ["Awaiting review", Clock, data.pending],
            ["Disputed", MessagesSquare, data.disputed],
            ["Hidden", EyeOff, data.hidden],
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
      <div className="ops-split">
        <section>
          <h2>Open barriers</h2>
          <p>
            {data.open} current reports across {data.affected} facilities.{" "}
            {data.affected > 50 &&
              "Showing the 50 facilities with the most open reports."}
          </p>
          {data.locations.length ? (
            <Distribution locations={data.locations} />
          ) : (
            <div className="clear-map">
              <Sticker kind="map" />
              <Feedback>No current barriers reported for this period.</Feedback>
              <Link className="more" to="/admin/facilities">
                Manage places <ArrowUpRight />
              </Link>
            </div>
          )}
        </section>
        <section>
          <h2>Resolution</h2>
          <p className="ops-rate">{rate === null ? "—" : rate + "%"}</p>
          <p>
            {data.barriers
              ? `${data.resolved} of ${data.barriers} visible barrier reports resolved. Stale reports remain in the total.`
              : "No visible barrier reports in this period."}
          </p>
          {!!data.barriers && (
            <div className="ops-meter" aria-hidden="true">
              <span
                style={{ width: (data.resolved / data.barriers) * 100 + "%" }}
              />
            </div>
          )}
          <dl className="ops-facts">
            <div>
              <dt>Resolved</dt>
              <dd>{data.resolved}</dd>
            </div>
            <div>
              <dt>Open</dt>
              <dd>{data.open}</dd>
            </div>
            <div>
              <dt>Stale</dt>
              <dd>{data.stale}</dd>
            </div>
          </dl>
          {data.features.length > 0 && (
            <>
              <h3>Open by feature</h3>
              <dl className="ops-facts">
                {data.features.map((row) => (
                  <div key={row.feature}>
                    <dt>{row.feature}</dt>
                    <dd>{row.count}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          <Link className="more" to="/admin/reports">
            Review all pending reports <ArrowUpRight />
          </Link>
        </section>
      </div>
      <p className="ops-count">
        Directory totals · {data.members} active accounts · {data.facilities}{" "}
        facilities
      </p>
    </>
  );
}
export function Overview() {
  const [period, setPeriod] = useState("all");
  const query = useAdminData("analytics", { period }, (signal) =>
    adminApi.analytics(period, signal),
  );
  return (
    <>
      <div className="ops-toolbar">
        <h2>Reporting activity</h2>
        <label>
          Reports filed{" "}
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="all">All time</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </label>
      </div>
      <Results query={query}>{({ data }) => <Figures data={data} />}</Results>
    </>
  );
}
