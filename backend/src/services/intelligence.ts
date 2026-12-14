import type { Facility, Report, CheckKind } from "@accessplus/shared";

export const policy = {
  halfLifeHours: 48,
  expiryHours: 96,
  resolutionHours: 24,
  baseline: 32,
  evidence: 10,
  reputation: 10,
  support: 50,
  challenge: 40,
  verifiedThreshold: 45,
};
export type Observation = {
  author: string;
  feature: string;
  condition: Report["condition"];
  observedAt: Date;
  reputation: number;
  photo: boolean;
  resolvedAt?: Date | null;
  clearanceAfter?: Date | null;
};
export type Check = {
  user: string;
  kind: CheckKind;
  at: Date;
  reputation: number;
};
const hour = 3600000;
export function evaluate(
  item: Observation,
  checks: Check[],
  now: number,
  weights = policy,
) {
  const age = (at: Date) => Math.max(0, now - at.getTime()) / hour;
  const decay = (at: Date) => 2 ** (-age(at) / weights.halfLifeHours);
  const fresh = (at: Date) => age(at) < weights.expiryHours;
  const independent = new Map<string, Check>();
  for (const check of checks) {
    if (check.user === item.author || !fresh(check.at)) continue;
    const previous = independent.get(check.user);
    if (!previous || previous.at < check.at) independent.set(check.user, check);
  }
  const votes = [...independent.values()];
  const confirmations = votes.filter((v) => v.kind === "verify");
  const disputes = votes.filter((v) => v.kind === "dispute");
  const last = Math.max(...confirmations.map((v) => v.at.getTime()), 0);
  const clear = votes.filter(
    (v) =>
      v.kind === "resolve" &&
      age(v.at) < weights.resolutionHours &&
      v.at.getTime() > Math.max(last, item.clearanceAfter?.getTime() ?? 0),
  );
  const resolved =
    !!item.resolvedAt || (item.condition !== "Accessible" && clear.length >= 2);
  const stale =
    !fresh(item.observedAt) &&
    !confirmations.length &&
    !disputes.length &&
    !clear.length;
  const mass = (group: Check[]) =>
    group.reduce(
      (sum, v) => sum + decay(v.at) * (1 + Math.min(1, v.reputation) * 0.25),
      0,
    );
  const strength = (group: Check[]) => 1 - Math.exp(-mass(group));
  const base =
    weights.baseline +
    (item.photo ? weights.evidence : 0) +
    weights.reputation * Math.min(1, item.reputation);
  const raw =
    base * decay(item.observedAt) +
    weights.support * strength(confirmations) -
    weights.challenge * strength([...disputes, ...clear]);
  const score =
    resolved || stale ? 0 : Math.min(100, Math.max(0, Math.round(raw)));
  const status: Facility["status"] = resolved
    ? "unknown"
    : stale
      ? "stale"
      : disputes.length || clear.length
        ? "disputed"
        : item.condition === "Unavailable"
          ? "blocked"
          : item.condition === "Limited access"
            ? "partial"
            : confirmations.length && score >= weights.verifiedThreshold
              ? "verified"
              : "unknown";
  return {
    feature: item.feature,
    condition: item.condition,
    status,
    score,
    resolved,
    confirmations: confirmations.length,
    disputes: disputes.length,
    clear: clear.length,
    verifiedAt: last ? new Date(last) : null,
  };
}
export function summarize(rows: ReturnType<typeof evaluate>[]) {
  const open = rows.filter((r) => !r.resolved);
  const current = open.filter((r) => r.status !== "stale");
  const conflict = current.some((r) =>
    current.some(
      (other) => other.feature === r.feature && other.condition !== r.condition,
    ),
  );
  const order: Facility["status"][] = [
    "disputed",
    "blocked",
    "partial",
    "unknown",
    "verified",
    "stale",
  ];
  const status = conflict
    ? "disputed"
    : (order.find((s) => open.some((r) => r.status === s)) ?? "unknown");
  const relevant = conflict ? current : open.filter((r) => r.status === status);
  const confidence = relevant.length
    ? Math.min(
        ...relevant.map((r) => r.score),
        status === "disputed" ? 25 : 100,
      )
    : null;
  const last = Math.max(
    0,
    ...relevant.map((r) => r.verifiedAt?.getTime() ?? 0),
  );
  return { status, confidence, verifiedAt: last ? new Date(last) : null };
}
