import { features, facilityInput, type Facility } from "@accessplus/shared";
import type { Connection } from "mongoose";
import { facilityModel } from "../models/facility.ts";
type Example = [
  string,
  Facility["category"],
  string,
  number,
  number,
  Facility["status"],
  number[],
];
// Fictional records. Sample ratings illustrate the interface only.
const examples: Example[] = [
  [
    "Egmore Reading Room",
    "Library",
    "Pantheon Road, Egmore",
    80.2578,
    13.0711,
    "verified",
    [0, 1, 2, 3],
  ],
  [
    "Crescent Arts Centre",
    "Museum",
    "College Road, Nungambakkam",
    80.2498,
    13.0655,
    "partial",
    [0, 2, 4],
  ],
  [
    "Garden Lane Clinic",
    "Healthcare",
    "Greams Road, Thousand Lights",
    80.2522,
    13.0598,
    "verified",
    [0, 1, 3, 4],
  ],
  [
    "Riverwalk Gardens",
    "Park",
    "Cooum Riverside, Egmore",
    80.2664,
    13.067,
    "unknown",
    [0, 5],
  ],
  [
    "Central Exchange",
    "Transit",
    "Station Road, Park Town",
    80.2748,
    13.081,
    "blocked",
    [1, 2],
  ],
  [
    "Anna Square Arcade",
    "Shopping",
    "Anna Salai, Royapettah",
    80.2645,
    13.0592,
    "partial",
    [1, 3, 4],
  ],
  [
    "Egmore Link Station",
    "Transit",
    "Gandhi Irwin Road, Egmore",
    80.2618,
    13.078,
    "stale",
    [0, 1, 3],
  ],
  [
    "Harbour Community Hall",
    "Civic",
    "Wallajah Road, Chepauk",
    80.2777,
    13.0648,
    "disputed",
    [0, 2],
  ],
  [
    "Lotus Health Centre",
    "Healthcare",
    "Purasawalkam High Road, Vepery",
    80.2534,
    13.0836,
    "unknown",
    [2, 4],
  ],
  [
    "Marina Learning Centre",
    "Library",
    "Triplicane High Road, Triplicane",
    80.2733,
    13.054,
    "verified",
    [0, 1, 5],
  ],
  [
    "Orchard Market",
    "Shopping",
    "Khader Nawaz Khan Road, Nungambakkam",
    80.2444,
    13.058,
    "unknown",
    [4],
  ],
  [
    "North Bank Park",
    "Park",
    "Harrington Road, Chetpet",
    80.242,
    13.0728,
    "verified",
    [0, 4, 5],
  ],
  [
    "Botanical Walk",
    "Park",
    "Cathedral Road, Gopalapuram",
    80.2533,
    13.0501,
    "partial",
    [0, 5],
  ],
  [
    "Thousand Lights Junction",
    "Transit",
    "Anna Salai, Thousand Lights",
    80.2595,
    13.0543,
    "unknown",
    [1],
  ],
  [
    "West Gate Gallery",
    "Museum",
    "Valluvar Kottam Road, Nungambakkam",
    80.2427,
    13.0511,
    "blocked",
    [2, 4],
  ],
];
export async function seedExamples(db: Connection) {
  if (!["accessplus_dev", "accessplus_test"].includes(db.name))
    throw new Error("Use a local development or test database.");
  const model = facilityModel(db);
  await model.init();
  for (const [
    index,
    [name, category, street, x, y, status, indices],
  ] of examples.entries()) {
    const data = facilityInput.parse({
      name,
      category,
      address: street + ", Chennai",
      location: { type: "Point", coordinates: [x, y] },
      features: indices.map((i) => features[i]),
    });
    const id = "aa040000000000000000" + String(index).padStart(4, "0");
    const known = status !== "unknown";
    await model.updateOne(
      { _id: id, demo: true },
      {
        $setOnInsert: {
          ...data,
          demo: true,
          status,
          verifiedAt: known
            ? new Date(
                Date.now() - (status === "stale" ? 240 : 2 + index) * 3600000,
              )
            : null,
          confidence: known
            ? {
                verified: 87,
                partial: 74,
                blocked: 80,
                disputed: 32,
                stale: 18,
                unknown: 0,
              }[status]
            : null,
        },
      },
      { upsert: true, timestamps: false },
    );
  }
}
