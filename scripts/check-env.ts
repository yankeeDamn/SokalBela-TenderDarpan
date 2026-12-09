// Run before deploy: the legal pages must not go live without real support details.
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
const missing = ["NEXT_PUBLIC_SUPPORT_EMAIL", "NEXT_PUBLIC_SUPPORT_PHONE"].filter((k) => !process.env[k]?.trim());
if (missing.length) {
  console.error(`Set these before deploying (Cashfree KYC needs them on /contact): ${missing.join(", ")}`);
  process.exit(1);
}
