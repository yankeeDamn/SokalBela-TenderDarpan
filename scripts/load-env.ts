// Import first. Lets scripts run locally with the same .env.local the website uses.
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
