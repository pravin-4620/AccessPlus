import { test, expect } from "vitest";
import sharp from "sharp";
import { preparePhoto } from "../../src/services/evidence.ts";
import { createReport, editReport, maxPhotoBytes } from "@accessplus/shared";
const blank = () =>
  sharp({
    create: { width: 64, height: 48, channels: 3, background: "#82a654" },
  });
test.each(["jpeg", "png", "webp"] as const)(
  "decodes %s and removes metadata",
  async (format) => {
    const file = await blank().withMetadata().toFormat(format).toBuffer();
    const result = await preparePhoto({
      buffer: file,
      mimetype: "image/" + format,
    });
    const meta = await sharp(result).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.width).toBe(64);
  },
);
test("rejects mismatched bytes, invalid images and large photos", async () => {
  for (const buffer of [
    await blank().png().toBuffer(),
    Buffer.from("invalid"),
  ]) {
    await expect(
      preparePhoto({ buffer, mimetype: "image/jpeg" }),
    ).rejects.toMatchObject({ status: 415 });
  }
  await expect(
    preparePhoto({
      buffer: Buffer.alloc(maxPhotoBytes + 1),
      mimetype: "image/png",
    }),
  ).rejects.toMatchObject({ status: 413 });
});
test("observation validation excludes private and immutable fields", () => {
  expect(editReport.safeParse({ revision: 1, authorId: "any" }).success).toBe(
    false,
  );
  expect(
    editReport.safeParse({ revision: 1, facilityId: "other" }).success,
  ).toBe(false);
  expect(createReport.safeParse({ description: " " }).success).toBe(false);
});
