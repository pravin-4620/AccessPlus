import { z } from "zod";
import { adminPeriods, reviewStates } from "@accessplus/shared";
const page = z
  .string()
  .regex(/^[1-9]\d{0,4}$/)
  .transform(Number)
  .default(1);
const q = z.string().trim().max(100).default("");
export const adminSearch = z.strictObject({ page, q });
export const queueQuery = adminSearch.extend({
  state: z.enum([...reviewStates, "disputed", "all"]).default("pending"),
});
export const periodQuery = z.strictObject({
  period: z.enum(adminPeriods).default("all"),
});
export type Search = z.output<typeof adminSearch>;
export type Queue = z.output<typeof queueQuery>;
export type Period = z.output<typeof periodQuery>["period"];
