import mongoose from "mongoose";
import { env } from "./env";

let connectionPromise: Promise<typeof mongoose> | null = null;

export async function connectDatabase(uri = env.mongoUri): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(uri);
  }
  try {
    await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}
