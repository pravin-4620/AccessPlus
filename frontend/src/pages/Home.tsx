import { CityRide } from "../components/CityRide";
import { lazy, Suspense, useState } from "react";
import { ArrowDown, ArrowUpRight, Radio } from "lucide-react";
import { Link } from "react-router-dom";
import { signals, StatusMark } from "../components/Status";
const Preview = lazy(() => import("../features/facilities/Preview"));
export function Home() {
  const [visible, show] = useState(false);
  return (
    <>
      <section className="hero">
        <CityRide />
        <div className="wrap">
          <div className="intro">
            <div className="eyebrow">
              <Radio />
              Community-powered accessibility
            </div>
            <h1>
              Know before
              <br />
              you{" "}
              <span>
                go.
                <svg aria-hidden="true" viewBox="0 0 165 21">
                  <path d="M2 13Q61 -3 160 5L164 13Q68 8 3 21Z" />
                </svg>
              </span>
            </h1>
            <p>
              Find out which places are accessible, what’s changed, and when
              someone last checked.
            </p>
            <div className="home-links">
              <Link className="action primary" to="/explore">
                Explore map <ArrowUpRight />
              </Link>
              <a href="#signals" className="more">
                Explore statuses <ArrowDown />
              </a>
            </div>
          </div>
        </div>
      </section>
      <section className="wrap overview" id="signals" tabIndex={-1}>
        <div className="section-head">
          <h2>Access at a glance</h2>
          <Link className="more" to="/guide">
            Full status guide <ArrowUpRight />
          </Link>
        </div>
        <ul className="signals">
          {signals.slice(0, 3).map((signal) => (
            <li key={signal.id}>
              <Link to={"/guide#" + signal.id}>
                <StatusMark signal={signal} />
                <div>
                  <h3>{signal.title}</h3>
                  <p>{signal.summary}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {visible ? (
        <Suspense fallback={<p role="status">Loading map…</p>}>
          <Preview />
        </Suspense>
      ) : (
        <div className="wrap preview-prompt">
          <button className="action" onClick={() => show(true)}>
            Preview Chennai map <ArrowDown />
          </button>
        </div>
      )}
    </>
  );
}
