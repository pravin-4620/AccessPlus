import { preserveDemo } from "../restore.ts";
import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { v2 as cloudinary } from "cloudinary";

import request from "supertest";
import sharp from "sharp";
import { reportResponse } from "@accessplus/shared";
import { cloudTestSettings } from "../cloud.ts";
import { secrets } from "../settings.ts";
import { createApp } from "../../src/app.ts";
import { connectDatabase } from "../../src/config/database.ts";
import { seedExamples } from "../../src/scripts/sampleFacilities.ts";
import { authModels } from "../../src/models/auth.ts";
import { reportModels } from "../../src/models/report.ts";
import { evidence } from "../../src/services/evidence.ts";

async function verifyDelivery(url: string | null, width: number) {
  if (!url) throw new Error("Expected Cloudinary evidence.");
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  expect(response.status).toBe(200);
  const meta = await sharp(
    Buffer.from(await response.arrayBuffer()),
  ).metadata();
  expect(meta.width).toBe(width);
  expect(meta.format).toBe("jpeg");
  expect(meta.exif).toBeUndefined();
}

test("live Cloudinary upload, delivery, replacement and removal through the API", async () => {
  const env = {
    ...secrets,
    ...cloudTestSettings(),
    NODE_ENV: "test" as const,
    PORT: 15100,
    CLIENT_URL: "http://localhost:15174",
    MONGODB_URI:
      "mongodb://127.0.0.1:27018/accessplus_test?replicaSet=accessplus",
  };
  const db = await connectDatabase(env.MONGODB_URI);
  const { User, Session } = authModels(db);
  const { Report, History } = reportModels(db);
  const email = randomUUID() + "@example.org";
  const client = request.agent(createApp(db, env));
  const path = "/api/v1/reports";
  const origin = env.CLIENT_URL;
  async function renew() {
    await client.post("/api/v1/auth/refresh").set("Origin", origin).expect(200);
  }
  // Observe the real SDK response. CDN caches can outlive deletion at the origin.
  const destroy = vi.spyOn(cloudinary.uploader, "destroy");
  async function verifyDeletion(index: number, expected: string) {
    expect(destroy.mock.calls[index]?.[0] === expected).toBe(true);
    const response = await destroy.mock.results[index]?.value;
    expect(response?.result).toBe("ok");
  }
  await seedExamples(db);
  const restore = await preserveDemo(db);
  try {
    await Promise.all([
      User.init(),
      Session.init(),
      Report.init(),
      History.init(),
    ]);
    await client
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Evidence test", email, password: randomUUID() })
      .expect(201);
    const image = await sharp({
      create: { width: 96, height: 64, channels: 3, background: "#c1f443" },
    })
      .png()
      .toBuffer();
    const input = {
      facilityId: "aa0400000000000000000000",
      submissionId: randomUUID(),
      feature: "Ramp",
      condition: "Accessible",
      location: { type: "Point", coordinates: [80.2578, 13.0711] },
      observedAt: new Date().toISOString(),
      description: "Temporary test observation on a fictional ramp.",
    };
    const created = await client
      .post(path)
      .set("Origin", origin)
      .field("report", JSON.stringify(input))
      .attach("photo", image, "sample.png")
      .expect(201);
    const item = reportResponse.parse(created.body).data;
    await verifyDelivery(item.photoUrl, 96);
    const first = (await Report.findById(item.id).orFail()).photo;
    if (!first) throw new Error("Missing original photo");
    const replacement = await sharp({
      create: { width: 144, height: 96, channels: 3, background: "#17643e" },
    })
      .webp()
      .toBuffer();
    await renew();
    const url = path + "/" + item.id;
    const replaced = await client
      .patch(url)
      .set("Origin", origin)
      .field("report", JSON.stringify({ revision: 1 }))
      .attach("photo", replacement, "replacement.webp")
      .expect(200);
    const updated = reportResponse.parse(replaced.body).data;
    await verifyDelivery(updated.photoUrl, 144);
    await verifyDeletion(0, first.publicId);
    const second = (await Report.findById(item.id).orFail()).photo;
    if (!second) throw new Error("Missing replacement photo");
    expect(updated.photoUrl).not.toBe(item.photoUrl);
    await renew();
    const removed = await client
      .patch(url)
      .set("Origin", origin)
      .send({ revision: 2, removePhoto: true })
      .expect(200);
    expect(reportResponse.parse(removed.body).data.photoUrl).toBeNull();
    await verifyDeletion(1, second.publicId);
    expect((await Report.findById(item.id).orFail()).photo).toBeNull();
    expect(await History.countDocuments({ report: item.id })).toBe(3);
  } finally {
    destroy.mockRestore();
    const user = await User.findOne({ email });
    if (user) {
      for (const row of await Report.find({ author: user._id }))
        if (row.photo) await evidence(env).discard(row.photo);
      await restore([user._id]);
      await Report.deleteMany({ author: user._id });
      await History.deleteMany({ actor: user._id });
      await Session.deleteMany({ user: user._id });
      await user.deleteOne();
    }
    await db.close();
  }
}, 120000);
