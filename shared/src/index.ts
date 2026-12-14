import { z } from "zod";
export const failure = z.object({
  success: z.literal(false),
  message: z.string(),
  errors: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      field: z.string().optional(),
    }),
  ),
});
export type Failure = z.infer<typeof failure>;
export const success = <T extends z.ZodType>(data: T) =>
  z.object({
    success: z.literal(true),
    message: z.string(),
    data,
    meta: z.object({}),
  });
export const health = success(
  z.object({
    status: z.literal("ready"),
    database: z.literal("connected"),
    checkedAt: z.iso.datetime(),
  }),
);

const password = z
  .string()
  .min(12, "Use at least 12 characters.")
  .refine(
    (v) => new TextEncoder().encode(v).length <= 72,
    "Use at most 72 bytes for your password.",
  );
export const loginInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password,
});
export const registerInput = loginInput.extend({
  name: z.string().trim().min(1, "Enter your name.").max(80),
});
export const account = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["user", "admin"]),
});
export type Account = z.infer<typeof account>;
export type Login = z.infer<typeof loginInput>;
export type Registration = z.infer<typeof registerInput>;
export const identity = success(account);
export const signedOut = success(z.null());
export const directory = success(
  z.object({
    users: z.array(account.extend({ active: z.boolean() })),
    page: z.number(),
    totalPages: z.number(),
  }),
);

export const categories = [
  "Transit",
  "Library",
  "Healthcare",
  "Shopping",
  "Park",
  "Civic",
  "Museum",
] as const;
export const features = [
  "Step-free entrance",
  "Elevator",
  "Ramp",
  "Accessible restroom",
  "Accessible parking",
  "Wide pathways",
] as const;
export const conditions = [
  "unknown",
  "verified",
  "partial",
  "blocked",
  "stale",
  "disputed",
] as const;
export const lng = z.number().min(-180).max(180);
export const lat = z.number().min(-90).max(90);
export const facilityInput = z.strictObject({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(250),
  category: z.enum(categories),
  location: z.strictObject({
    type: z.literal("Point"),
    coordinates: z.tuple([lng, lat]),
  }),
  features: z
    .array(z.enum(features))
    .max(features.length)
    .refine((list) => new Set(list).size === list.length),
});
export const facilityPatch = facilityInput
  .partial()
  .refine((data) => Object.keys(data).length > 0);
export const reportFeatures = [...features, "Automatic door", "Other"] as const;
export const observations = [
  "Unavailable",
  "Limited access",
  "Accessible",
] as const;
export const maxPhotoBytes = 5 * 1024 * 1024;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const observation = z.strictObject({
  feature: z.enum(reportFeatures),
  condition: z.enum(observations),
  description: z
    .string()
    .trim()
    .min(10, "Describe what you saw in at least 10 characters.")
    .max(1500),
  observedAt: z.iso.datetime(),
});
const reporterName = z.string().min(1).max(80).nullable().default(null);
export const reportPreview = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/),
  feature: observation.shape.feature,
  condition: observation.shape.condition,
  description: z.string(),
  observedAt: z.iso.datetime(),
  reporterName,
  resolvedAt: z.iso.datetime().nullable(),
  stale: z.boolean(),
  clear: z.int().nonnegative(),
});
export const facility = facilityInput.extend({
  latestReport: reportPreview.nullable().default(null),
  id: z.string().regex(/^[a-f\d]{24}$/),
  demo: z.boolean(),
  status: z.enum(conditions),
  verifiedAt: z.iso.datetime().nullable(),
  confidence: z.number().min(0).max(100).nullable(),
  distance: z.number().nonnegative().optional(),
});
export type Facility = z.infer<typeof facility>;
export type FacilityInput = z.infer<typeof facilityInput>;
export const facilityResponse = success(facility);
export const placesResponse = success(z.array(facility)).extend({
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});
export const areasResponse = success(
  z.array(z.object({ label: z.string(), lat, lng })),
);

export const createReport = observation.extend({
  facilityId: facility.shape.id,
  location: facility.shape.location,
  submissionId: z.uuid(),
});
export const editReport = observation.partial().extend({
  revision: z.int().positive(),
  removePhoto: z.boolean().optional(),
});
export const assessment = z.object({
  status: z.enum(conditions),
  score: z.int().min(0).max(100),
  confirmations: z.int().nonnegative(),
  disputes: z.int().nonnegative(),
  clear: z.int().nonnegative(),
  resolved: z.boolean(),
  verifiedAt: z.iso.datetime().nullable(),
});
export const report = observation.extend({
  assessment: assessment.optional(),
  id: facility.shape.id,
  reporterName,
  authorId: facility.shape.id,
  facilityId: facility.shape.id,
  facilityName: z.string(),
  location: facility.shape.location,
  demo: z.boolean(),
  revision: z.int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  photoUrl: z.url({ protocol: /^https$/ }).nullable(),
  distance: z.number().optional(),
});
export type Report = z.infer<typeof report>;
export type NewReport = z.infer<typeof createReport>;
export type ReportEdit = z.infer<typeof editReport>;
export const reportResponse = success(report);
export const reportsResponse = success(z.array(report)).extend({
  meta: placesResponse.shape.meta,
});

export const checkKinds = ["verify", "dispute", "resolve"] as const;
export type CheckKind = (typeof checkKinds)[number];
export const checkInput = z.strictObject({ revision: z.int().positive() });
export const checksResponse = success(
  z.object({
    assessment,
    revision: z.int(),
    checked: z.boolean(),
    canClear: z.boolean(),
    events: z.array(
      z.object({
        kind: z.enum(checkKinds),
        at: z.iso.datetime(),
        revision: z.int(),
        id: facility.shape.id,
      }),
    ),
    total: z.int(),
  }),
);

export const noticeKinds = [
  "verified",
  "disputed",
  "clearance",
  "resolved",
] as const;
export const notice = z.object({
  id: facility.shape.id,
  reportId: facility.shape.id,
  facilityName: z.string(),
  feature: z.enum(reportFeatures),
  kind: z.enum(noticeKinds),
  revision: z.int().positive(),
  createdAt: z.iso.datetime(),
  read: z.boolean(),
});
export type Notice = z.infer<typeof notice>;
export const notificationsResponse = success(z.array(notice)).extend({
  meta: z.object({
    unread: z.int().nonnegative(),
    page: z.int().positive(),
    totalPages: z.int().nonnegative(),
  }),
});
export const readResponse = success(notice);
export const livePath = "/api/v1/socket.io";
export const liveScope = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("facility"), id: facility.shape.id }),
  z.strictObject({ type: z.literal("report"), id: facility.shape.id }),
  z.strictObject({ type: z.literal("feed") }),
  z.strictObject({ type: z.literal("inbox") }),
]);
export type LiveScope = z.infer<typeof liveScope>;
export const liveEvents = [
  "report:created",
  "report:edited",
  "report:verified",
  "report:disputed",
  "report:clearance",
  "report:resolved",
  "facility:status-updated",
  "notification:new",
  "notification:read",
] as const;
export const liveHint = z.strictObject({
  id: facility.shape.id,
  facilityId: facility.shape.id.optional(),
  reportId: facility.shape.id.optional(),
});

export const profileEdit = registerInput.pick({ name: true });
export const activityFilters = ["all", "checks", "resolved"] as const;
export type ActivityFilter = (typeof activityFilters)[number];
export const contributionQuery = z.strictObject({
  filter: z.enum(activityFilters).default("all"),
  page: z
    .string()
    .regex(/^[1-9]\d{0,4}$/)
    .transform(Number)
    .default(1),
});
const nonnegative = z.int().nonnegative();
const impact = z.object({
  reports: nonnegative,
  edits: nonnegative,
  checks: nonnegative,
  confirmations: nonnegative,
  disputes: nonnegative,
  clearances: nonnegative,
  resolved: nonnegative,
  places: nonnegative,
  reputation: nonnegative.max(10),
  joinedAt: z.iso.datetime(),
});
const contribution = z.object({
  id: facility.shape.id,
  reportId: facility.shape.id,
  facilityName: z.string(),
  kind: z.enum(["created", "edited", "resolved", ...checkKinds]),
  revision: z.int().positive(),
  feature: z.enum(reportFeatures),
  condition: z.enum(observations),
  at: z.iso.datetime(),
  demo: z.boolean(),
});
export const contributionsResponse = success(
  z.object({ impact, activity: z.array(contribution) }),
).extend({
  meta: z.object({
    page: z.int().positive(),
    total: nonnegative,
    totalPages: nonnegative,
  }),
});
export type Contribution = z.infer<typeof contribution>;
export type Impact = z.infer<typeof impact>;

export const reviewStates = ["pending", "approved", "hidden"] as const;
export const adminPeriods = ["7", "30", "all"] as const;
const reason = z
  .string()
  .trim()
  .min(5, "Explain the decision in at least 5 characters.")
  .max(400);
export const moderationInput = z.strictObject({
  state: z.enum(["approved", "hidden"]),
  revision: z.int().positive(),
  version: nonnegative,
  reason,
});
export const accessInput = z.strictObject({ active: z.boolean(), reason });
export type ModerationInput = z.infer<typeof moderationInput>;
export type AccessInput = z.infer<typeof accessInput>;
export const adminReport = report.extend({
  state: z.enum(reviewStates),
  version: nonnegative,
});
export type AdminReport = z.infer<typeof adminReport>;
export const adminReports = success(z.array(adminReport)).extend({
  meta: placesResponse.shape.meta,
});
export const moderationResult = success(
  z.object({
    id: facility.shape.id,
    state: z.enum(reviewStates),
    version: nonnegative,
  }),
);
export const accessResult = success(
  z.object({ id: facility.shape.id, active: z.boolean() }),
);
export const auditActions = [
  "report.approve",
  "report.hide",
  "report.restore",
  "user.bootstrap",
  "user.suspend",
  "user.reinstate",
  "facility.create",
  "facility.edit",
] as const;
export const auditResponse = success(
  z.array(
    z.object({
      id: facility.shape.id,
      actorId: facility.shape.id,
      actor: z.string(),
      action: z.enum(auditActions),
      targetId: facility.shape.id,
      target: z.string(),
      before: z.string(),
      after: z.string(),
      reason: z.string(),
      at: z.iso.datetime(),
    }),
  ),
).extend({ meta: placesResponse.shape.meta });
export const analyticsResponse = success(
  z.object({
    total: nonnegative,
    pending: nonnegative,
    hidden: nonnegative,
    disputed: nonnegative,
    barriers: nonnegative,
    resolved: nonnegative,
    open: nonnegative,
    stale: nonnegative,
    facilities: nonnegative,
    members: nonnegative,
    affected: nonnegative,
    demo: nonnegative,
    features: z.array(
      z.object({ feature: z.enum(reportFeatures), count: nonnegative }),
    ),
    locations: z.array(
      z.object({
        id: facility.shape.id,
        name: z.string(),
        location: facility.shape.location,
        count: nonnegative,
        demo: z.boolean(),
      }),
    ),
  }),
);
export type Analytics = z.infer<typeof analyticsResponse>["data"];
