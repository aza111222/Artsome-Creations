import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Reference material and agent skills are not app code.
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "next-env.d.ts", ".agents/**", "docs/**", "references/**", "Dashboards and pages/**"]),
]);
