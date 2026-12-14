import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";

const dir = resolve(".local/mongo");
const host = "127.0.0.1:27018";
const name = "accessplus";
const action = process.argv[2];
const client = new mongoose.mongo.MongoClient(
  "mongodb://" + host + "/?directConnection=true",
  { serverSelectionTimeoutMS: 1200 },
);
const admin = client.db("admin");
async function manage() {
  if (action === "start") {
    mkdirSync(dir, { recursive: true });
    try {
      await client.connect();
    } catch {
      execFileSync(
        "mongod",
        [
          "--dbpath",
          dir,
          "--logpath",
          resolve(".local/mongo.log"),
          "--bind_ip",
          "127.0.0.1",
          "--port",
          "27018",
          "--replSet",
          name,
          "--fork",
        ],
        { stdio: "inherit" },
      );
      await client.connect();
    }
  }
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  if (parsed.storage?.dbPath !== dir || parsed.replication?.replSet !== name)
    throw new Error("Port 27018 does not belong to this workspace");
  if (action === "stop") {
    try {
      await admin.command({ shutdown: 1, force: true });
    } catch (error) {
      // A successful shutdown closes the socket before MongoDB can respond.
      if (!(error instanceof mongoose.mongo.MongoNetworkError)) throw error;
    }
    console.log("Requested local MongoDB shutdown");
    return;
  }
  const hello = await admin.command({ hello: 1 });
  if (!hello.setName)
    await admin.command({
      replSetInitiate: { _id: name, members: [{ _id: 0, host }] },
    });
  for (let i = 0; i < 40; i++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) {
      console.log("AccessPlus replica set ready on " + host);
      return;
    }
    await delay(500);
  }
  throw new Error("Election timed out");
}
try {
  await manage();
} finally {
  await client.close();
}
