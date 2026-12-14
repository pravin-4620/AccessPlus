import { createInterface } from "node:readline/promises";
import { config } from "dotenv";
import { readEnv } from "../config/env.ts";
import { connectDatabase } from "../config/database.ts";
import { firstAdmin } from "./firstAdmin.ts";
config({ quiet: true });
const env = readEnv(process.env);
if (
  env.NODE_ENV !== "development" ||
  env.MONGODB_URI !==
    "mongodb://127.0.0.1:27018/accessplus_dev?replicaSet=accessplus"
) {
  throw new Error(
    "Administrator setup only runs against the local AccessPlus development database.",
  );
}
const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
});
try {
  const email = (
    await terminal.question("Email of your registered local account: ")
  ).trim();
  const answer = await terminal.question(
    "Grant this account administrator access and end its sessions? Type yes to confirm: ",
  );
  if (answer.trim() === "yes") {
    const db = await connectDatabase(env.MONGODB_URI);
    try {
      const result = await firstAdmin(db, email);
      const messages = {
        created: "Administrator ready. Sign in again and open /admin.",
        missing:
          "No active member with that email. Register or check the address.",
        invalid: "Enter a valid email address.",
        exists: "Administrator setup has already been completed.",
      };
      console.log(messages[result]);
      if (result !== "created") process.exitCode = 1;
    } finally {
      await db.close();
    }
  } else console.log("Cancelled. No account was changed.");
} finally {
  terminal.close();
}
