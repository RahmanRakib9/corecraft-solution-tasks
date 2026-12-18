import dotenv from "dotenv";
import path from "path";

const cwd = process.cwd();
const backendEnvPath = path.resolve(cwd, ".env");
const backendEnvLocalPath = path.resolve(cwd, ".env.local");
const rootEnvPath = path.resolve(cwd, "..", ".env");
const rootEnvLocalPath = path.resolve(cwd, "..", ".env.local");
dotenv.config({ path: backendEnvLocalPath });
dotenv.config({ path: backendEnvPath });
dotenv.config({ path: rootEnvLocalPath });
dotenv.config({ path: rootEnvPath });

const isProduction = process.env.NODE_ENV === "production";
const missingProductionSettings = isProduction
  ? ["MONGODB_URI", "JWT_SECRET", "CRON_SECRET"].filter(name => !process.env[name])
  : [];

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGODB_URI || (isProduction ? "" : "mongodb://127.0.0.1:27017/corecraft"),
  jwtSecret: process.env.JWT_SECRET || (isProduction ? "" : "development-only-secret"),
  cronSecret: process.env.CRON_SECRET,
  expiryMinutes: Number(process.env.BOOKING_EXPIRY_MINUTES ?? 10),
  feePercentage: Number(process.env.PLATFORM_FEE_PERCENTAGE ?? 10),
  clientUrl: process.env.CLIENT_URL || (isProduction ? "*" : "http://localhost:5173"),
  missingProductionSettings
};
