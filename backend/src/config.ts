import { config as load } from "dotenv";
load({ path: "../.env", quiet: true });

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  console.error("JWT_SECRET is not set. Add it to the .env file in the project root.");
  process.exit(1);
}
if (jwtSecret === "change-me" || jwtSecret.length < 16) {
  console.warn("WARNING: JWT_SECRET is weak. Use a long random value before deploying.");
}

export const config = {
  jwtSecret,
  port: Number(process.env.PORT) || 4000,
  corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((s) => s.trim()),
};
