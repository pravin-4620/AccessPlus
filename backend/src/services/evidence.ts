import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "node:crypto";
import { maxPhotoBytes, photoTypes } from "@accessplus/shared";
import { ApiError } from "../middleware/errors.ts";
import type { Env } from "../config/env.ts";

export type Photo = { publicId: string; url: string };
export async function preparePhoto(
  file: Pick<Express.Multer.File, "buffer" | "mimetype">,
) {
  if (file.buffer.length > maxPhotoBytes)
    throw new ApiError(413, "PHOTO_SIZE", "Photos must be 5 MB or smaller.");
  try {
    const image = sharp(file.buffer, {
      limitInputPixels: 25000000,
      failOn: "warning",
    });
    const info = await image.metadata();
    if (
      !photoTypes.includes(file.mimetype) ||
      file.mimetype !== "image/" + info.format ||
      (info.pages ?? 1) !== 1
    )
      throw new Error();
    // Decode and re-encode without original EXIF or GPS metadata.
    return await image
      .rotate()
      .resize({
        width: 2048,
        height: 2048,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "white" })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    throw new ApiError(
      415,
      "INVALID_PHOTO",
      "Choose a valid, still JPEG, PNG or WebP photo up to 25 megapixels.",
    );
  }
}
export function evidence(env: Env) {
  const options = {
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
    timeout: 20000,
  };
  const available = !!(
    options.cloud_name &&
    options.api_key &&
    options.api_secret
  );
  async function upload(file: Express.Multer.File): Promise<Photo> {
    const buffer = await preparePhoto(file);
    if (!available)
      throw new ApiError(
        503,
        "PHOTO_UNAVAILABLE",
        "Cloudinary is not configured. Remove the photo to submit without it.",
      );
    try {
      return await new Promise<Photo>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            ...options,
            resource_type: "image",
            overwrite: false,
            // A public ID prefix alone leaves assets at the root in dynamic folder mode.
            folder: "accessplus/" + env.NODE_ENV,
            public_id: randomUUID(),
          },
          (err, result) => {
            if (
              err ||
              !result?.secure_url?.startsWith("https://") ||
              !result.public_id
            )
              return reject(new Error());
            resolve({ publicId: result.public_id, url: result.secure_url });
          },
        );
        stream.once("error", reject);
        stream.end(buffer);
      });
    } catch {
      throw new ApiError(
        502,
        "PHOTO_FAILED",
        "Cloudinary upload failed. Try again or remove the photo.",
      );
    }
  }
  async function discard(photo: Photo) {
    try {
      if (!available) throw new Error();
      await cloudinary.uploader.destroy(photo.publicId, {
        ...options,
        invalidate: true,
      });
    } catch {
      console.error("Cloudinary cleanup failed for asset", photo.publicId);
    }
  }
  return { upload, discard };
}
