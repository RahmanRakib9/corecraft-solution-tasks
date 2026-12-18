import { connectDatabase } from "./config/database";
import { app } from "./app";
import { env } from "./config/env";
import { startReservationExpirationJob } from "./jobs/expireReservations";

async function start() {
  await connectDatabase();
  startReservationExpirationJob();
  app.listen(env.port, () => console.log(`Backend listening on http://localhost:${env.port}`));
}

start().catch(error => {
  console.error("Failed to start backend", error);
  process.exit(1);
});
