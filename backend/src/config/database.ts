import mongoose from "mongoose";
export async function connectDatabase(uri: string) {
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 4000,
    bufferCommands: false,
  });
  connection.on("error", () => console.error("MongoDB connection error"));
  try {
    return await connection.asPromise();
  } catch {
    await connection.close();
    throw new Error("MongoDB connection failed");
  }
}
