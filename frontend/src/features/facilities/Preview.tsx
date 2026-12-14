import { useNavigate } from "react-router-dom";
import { CityMap, chennai } from "./CityMap";
import { useFacilities } from "./queries";
import { NextLink, Feedback } from "../../components/Controls";
export default function Preview() {
  const navigate = useNavigate();
  const { data, error } = useFacilities({
    lat: chennai.lat,
    lng: chennai.lng,
    radius: 3500,
  });
  return (
    <section className="wrap preview">
      <div className="section-head">
        <h2>Explore Chennai</h2>
        <NextLink to="/explore">Open map</NextLink>
      </div>
      {error ? (
        <Feedback error>{error.message}</Feedback>
      ) : !data ? (
        <Feedback>Loading places…</Feedback>
      ) : (
        <>
          {data.data.some((f) => f.demo) && (
            <p>Demo data · Fictional places and sample conditions</p>
          )}
          {!data.data.length && <p>No facilities listed here yet.</p>}
          <CityMap
            compact
            view={{ ...chennai, zoom: 12 }}
            places={data.data}
            onSelect={(p) => navigate("/facilities/" + p.id)}
          />
        </>
      )}
    </section>
  );
}
