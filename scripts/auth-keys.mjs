import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const path = "backend/.env";
const contents = readFileSync(path, "utf8");
const configured = contents.replace(
  /^JWT_(ACCESS|REFRESH)_SECRET=$/gm,
  (field) => field + randomBytes(48).toString("hex"),
);
if (contents !== configured) writeFileSync(path, configured);
