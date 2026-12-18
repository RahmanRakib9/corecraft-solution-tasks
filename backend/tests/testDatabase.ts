import { connectDatabase } from "../src/config/database";

export async function connectTestDatabase() {
  const uri = process.env.TEST_MONGODB_URI;
  if (!uri) throw new Error("Set TEST_MONGODB_URI to an isolated MongoDB replica-set database before running tests.");
  await connectDatabase(uri);
}
