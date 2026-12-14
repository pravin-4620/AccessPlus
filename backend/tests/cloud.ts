import { readFileSync } from "node:fs";
import { parse } from "dotenv";
export function cloudTestSettings() {
  const config = { ...parse(readFileSync("backend/.env")), ...process.env };
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    config;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET)
    throw new Error(
      "Set all three Cloudinary fields in backend/.env to run live upload tests.",
    );
  return { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET };
}
