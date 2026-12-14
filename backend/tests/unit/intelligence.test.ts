import { expect, test } from "vitest";
import {
  evaluate,
  summarize,
  type Observation,
  type Check,
} from "../../src/services/intelligence.ts";
const now = Date.UTC(2026, 2, 5);
const ago = (h = 0) => new Date(now - 3600000 * h);
const item: Observation = {
  author: "a",
  feature: "Ramp",
  condition: "Accessible",
  observedAt: ago(),
  reputation: 0,
  photo: false,
};
const vote = (user: string, kind: Check["kind"] = "verify", h = 0): Check => ({
  user,
  kind,
  at: ago(h),
  reputation: 0,
});
test("independent checks only, capped support and weighted evidence", () => {
  const result = evaluate(item, [vote("a"), vote("b"), vote("b")], now);
  expect(result).toMatchObject({ confirmations: 1, status: "verified" });
  expect(
    evaluate({ ...item, reputation: 1, photo: true }, [vote("b")], now).score,
  ).toBeGreaterThan(result.score);
  expect(evaluate(item, [], now).status).toBe("unknown");
  expect(
    evaluate(item, [vote("b"), vote("c", "dispute")], now).score,
  ).toBeLessThan(result.score);
});
test("freshness decays and expires at the boundary", () => {
  expect(evaluate({ ...item, observedAt: ago(48) }, [], now).score).toBe(16);
  expect(
    evaluate({ ...item, observedAt: ago(96) }, [vote("b", "verify", 96)], now),
  ).toMatchObject({ score: 0, status: "stale" });
});
test("resolution requires two recent witnesses after the last confirmation", () => {
  const barrier = { ...item, condition: "Unavailable" as const };
  const first = vote("b", "resolve", 2),
    second = vote("c", "resolve");
  expect(evaluate(barrier, [first, second], now).resolved).toBe(true);
  for (const votes of [
    [first, first],
    [first, second, vote("d", "verify", 1)],
    [second, vote("b", "resolve", 24)],
  ])
    expect(evaluate(barrier, votes, now)).toMatchObject({
      resolved: false,
      status: "disputed",
    });
  expect(summarize([evaluate(barrier, [first, second], now)]).status).toBe(
    "unknown",
  );
});
test("conflicts are feature-specific and resolved evidence cannot override a barrier", () => {
  const barrier = evaluate({ ...item, condition: "Unavailable" }, [], now);
  expect(summarize([barrier, evaluate(item, [vote("c")], now)]).status).toBe(
    "disputed",
  );
  expect(
    summarize([barrier, evaluate({ ...item, feature: "Elevator" }, [], now)])
      .status,
  ).toBe("blocked");
  expect(
    summarize([evaluate({ ...item, condition: "Limited access" }, [], now)])
      .status,
  ).toBe("partial");
});
