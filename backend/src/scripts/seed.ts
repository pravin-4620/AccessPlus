import { config } from "dotenv";
import { readEnv } from "../config/env.ts";
import { connectDatabase } from "../config/database.ts";
import { seedExamples } from "./sampleFacilities.ts";
config({ quiet: true });
const env = readEnv(process.env);
if (
  env.NODE_ENV !== "development" ||
  env.MONGODB_URI !==
    "mongodb://127.0.0.1:27018/accessplus_dev?replicaSet=accessplus"
)
  throw new Error(
    "The seed requires the local AccessPlus development database.",
  );
const db = await connectDatabase(env.MONGODB_URI);
try {
  await seedExamples(db);
  console.log("Chennai demo facilities ready");
} finally {
  await db.close();
}
