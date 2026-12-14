import { ReportFeed } from "../reports/Feed";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, MapPin, Check } from "lucide-react";
import { Action, Feedback } from "../../components/Controls";
import { StatusMark } from "../../components/Status";
import { useAccount } from "../auth/session";
import { CityMap } from "./CityMap";
import { useFacility, statusOf, pointOf } from "./queries";
export default function Details() {
  const { id = "" } = useParams();
  const { data: item, error, refetch } = useFacility(id);
  const admin = useAccount().data?.role === "admin";
  const { state } = useLocation();
  const back = (
    <Link
      className="more"
      state={state?.searchState}
      to={state?.from?.startsWith("/explore?") ? state.from : "/explore"}
    >
      <ArrowLeft />
      Explore places
    </Link>
  );
  if (!item)
    return (
      <section className="wrap article">
        {back}
        <h1>Facility details</h1>
        <Feedback error={!!error}>
          {error?.message ?? "Loading place…"}
        </Feedback>
        {error && <Action onClick={() => void refetch()}>Try again</Action>}
      </section>
    );
  const [lat, lng] = pointOf(item);
  const signal = statusOf(item);
  return (
    <section className="wrap place-detail">
      <div className="section-head">
        {back}
        {admin && (
          <Link className="more" to={"/admin/facilities/" + id}>
            Edit place
          </Link>
        )}
      </div>
      {item.demo && (
        <p className="sample">
          Demo only · Fictional place and sample conditions. Do not use for
          travel.
        </p>
      )}
      <div className="detail-grid">
        <div>
          <span className="eyebrow">
            <MapPin />
            {item.category}
          </span>
          <h1>{item.name}</h1>
          <p>{item.address}</p>
          <div className="condition">
            <StatusMark signal={signal} />
            <div>
              <h2>{signal.title}</h2>
              <p>{signal.summary}</p>
            </div>
          </div>
          <dl>
            <dt>Last verified</dt>
            <dd>
              {item.verifiedAt ? (
                <time dateTime={item.verifiedAt}>
                  {new Date(item.verifiedAt).toLocaleString()}
                </time>
              ) : (
                "No verification yet"
              )}
            </dd>
            <dt>Evidence confidence</dt>
            <dd>
              {item.confidence === null
                ? "Not rated"
                : item.confidence + " / 100"}
            </dd>
          </dl>
          <p>
            Confidence describes the strength of the evidence.{" "}
            <Link to={"/guide#" + item.status}>Read the status guide</Link>
          </p>
          <h2>Listed features</h2>
          <p>
            Availability can change. Check with the facility before visiting.
          </p>
          <ul>
            {item.features.map((f) => (
              <li key={f}>
                <Check />
                {f}
              </li>
            ))}
          </ul>
          {!item.features.length && <p>No features listed.</p>}
        </div>
        <div className="locator">
          <CityMap compact view={{ lat, lng, zoom: 16 }} places={[item]} />
          <div className="section-head">
            <span>
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
            <a
              className="more"
              href={
                "https://www.openstreetmap.org/?mlat=" +
                lat +
                "&mlon=" +
                lng +
                "#map=16/" +
                lat +
                "/" +
                lng
              }
            >
              OpenStreetMap <ArrowUpRight />
            </a>
          </div>
        </div>
      </div>
      <ReportFeed
        key={item.id}
        filters={{ facilityId: item.id }}
        title="Community reports"
      />
    </section>
  );
}
