import { z } from "zod";
const schema = z
  .object({
    LOCAL_PROXY: z.enum(["0", "1"]).optional(),
    SERVE_WEB: z.enum(["0", "1"]).optional(),
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
    CLOUDINARY_API_KEY: z.string().trim().optional(),
    CLOUDINARY_API_SECRET: z.string().trim().optional(),
    NOMINATIM_URL: z.url({ protocol: /^https?$/ }).optional(),
    JWT_ACCESS_SECRET: z.string().trim().min(32),
    JWT_REFRESH_SECRET: z.string().trim().min(32),
    PORT: z.coerce.number().int().min(1).max(65535),
    CLIENT_URL: z
      .url({ protocol: /^https?$/ })
      .refine((value) => new URL(value).origin === value),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\/[^\s/]+\/[^\s/?]+(?:\?\S*)?$/),
  })
  .refine(
    (env) => {
      const fields = [
        env.CLOUDINARY_CLOUD_NAME,
        env.CLOUDINARY_API_KEY,
        env.CLOUDINARY_API_SECRET,
      ];
      return fields.every(Boolean) || !fields.some(Boolean);
    },
    { path: ["CLOUDINARY"] },
  )
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    path: ["JWT_REFRESH_SECRET"],
  })
  .refine(
    (env) =>
      env.NODE_ENV !== "production" || env.CLIENT_URL.startsWith("https://"),
    { path: ["CLIENT_URL"] },
  );
export type Env = z.infer<typeof schema>;
export function readEnv(source: NodeJS.ProcessEnv) {
  const result = schema.safeParse(source);
  if (!result.success)
    throw new Error(
      "Invalid configuration: " +
        result.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  return result.data;
}
