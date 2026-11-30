import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AGENTS.md is written by the owner; do not let `next dev` add to it.
  agentRules: false,
  // The round development badge covered the Sign out link. Errors still show on screen.
  devIndicators: false,
  async redirects() {
    return [{ source: "/", destination: "/login", permanent: false }];
  },
};

export default nextConfig;
