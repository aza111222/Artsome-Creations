// Writes the local Supabase address and public key into .env.local, so nobody copies keys by hand.
// Usage: npm run db:env   (the local database must be running)
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

let status;
try {
  const output = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  status = JSON.parse(output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1));
} catch {
  console.error("Could not read the local database. Start it first: npm run db:start");
  process.exit(1);
}

// Only the public key is used. Secret keys are never written.
const values = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY ?? status.ANON_KEY,
};
if (Object.values(values).some((value) => !value)) {
  console.error("The database status did not include the address and public key.");
  process.exit(1);
}

const file = ".env.local";
const kept = existsSync(file)
  ? readFileSync(file, "utf8").split(/\r?\n/).filter((line) => line && !(line.split("=")[0] in values))
  : [];
writeFileSync(file, [...kept, ...Object.entries(values).map(([key, value]) => `${key}=${value}`), ""].join("\n"));
console.log("Saved .env.local. Restart the app (npm run dev).");
