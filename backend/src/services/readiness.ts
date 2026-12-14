import type { Connection } from "mongoose";
import { ApiError } from "../middleware/errors.ts";
export async function checkDatabase(connection: Connection) {
  try {
    if (!connection.db || connection.readyState !== 1) throw new Error();
    const hello = await connection.db
      .admin()
      .command({ hello: 1 }, { timeoutMS: 2500 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error();
    return {
      status: "ready",
      database: "connected",
      checkedAt: new Date().toISOString(),
    } as const;
  } catch {
    throw new ApiError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database replica set is unavailable",
    );
  }
}
