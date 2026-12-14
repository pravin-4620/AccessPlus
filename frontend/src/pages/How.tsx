import { Poster } from "../components/Sticker";
import { Route } from "lucide-react";
import { NextLink } from "../components/Controls";
const steps = [
  [
    "Start with the route",
    "An accessible entrance only helps if the path to it is clear. Check each part of the trip, from the pavement to the elevator and the room you need.",
  ],
  [
    "Look for recent observations",
    "A blocked ramp can reopen in minutes. The observation time tells you when someone actually saw the condition. Older information carries less weight.",
  ],
  [
    "Compare community reports",
    "Independent confirmations add support. Photos can clarify which feature is affected, while conflicting observations call for another check. Confidence describes the evidence, not the probability that a place will work for you.",
  ],
  [
    "Check what changed",
    "A repair report is a reason to check again. Confirmation that the elevator is working applies to that elevator alone. Other barriers may remain.",
  ],
];
export function How() {
  return (
    <section className="wrap article">
      <Poster kind="map">
        <div className="eyebrow">
          <Route />
          AccessPlus
        </div>
        <h1>How it works</h1>
      </Poster>
      <p>
        A place can have a ramp and still be hard to enter. AccessPlus connects
        accessibility features with observations from people who use them.
      </p>
      {steps.map(([title, description], index) => (
        <article key={title}>
          <span className="number">0{index + 1}</span>
          <div>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
        </article>
      ))}
      <NextLink to="/guide">Read the status guide</NextLink>
    </section>
  );
}
