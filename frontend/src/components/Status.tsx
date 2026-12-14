import {
  Check,
  Minus,
  X,
  Clock3,
  HelpCircle,
  ArrowLeftRight,
} from "lucide-react";
export const signals = [
  {
    id: "verified",
    title: "Verified accessible",
    summary: "Recently checked by the community.",
    detail:
      "Recent observations support access along the route checked. Look for the specific features you need, such as a step-free entrance or an accessible restroom.",
    icon: Check,
  },
  {
    id: "partial",
    title: "Partially accessible",
    summary: "Some features have limited access.",
    detail:
      "A usable route remains, but a feature is affected. For example, a side entrance may be blocked while the main ramp is open.",
    icon: Minus,
  },
  {
    id: "blocked",
    title: "Temporarily inaccessible",
    summary: "A barrier currently prevents access.",
    detail:
      "A critical feature is unavailable. If the only elevator is out of service, the upper floors may have no step-free route.",
    icon: X,
  },
  {
    id: "unknown",
    title: "Unverified",
    summary: "There is too little information to tell.",
    detail:
      "No recent observation establishes whether the feature is usable. Contact the facility to check before travelling.",
    icon: HelpCircle,
  },
  {
    id: "stale",
    title: "Stale information",
    summary: "The last check is out of date.",
    detail:
      "Conditions may have changed since the last observation. Older reports remain useful as history, but cannot confirm current access.",
    icon: Clock3,
  },
  {
    id: "disputed",
    title: "Disputed information",
    summary: "Recent observations disagree.",
    detail:
      "People have reported conflicting conditions. Check whether they used the same route or entrance and seek a fresh observation.",
    icon: ArrowLeftRight,
  },
] as const;
export type Signal = (typeof signals)[number];
export function StatusMark({ signal }: { signal: Signal }) {
  return (
    <span className={"mark " + signal.id}>
      <signal.icon strokeWidth={2.6} />
    </span>
  );
}
