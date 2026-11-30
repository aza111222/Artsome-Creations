import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AGENTS.md is written by the owner; do not let `next dev` add to it.
  agentRules: false,
  async redirects() {
    return [{ source: "/", destination: "/login", permanent: false }];
  },
};

export default nextConfig;
