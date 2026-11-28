import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    // The ChatGPT Mentions section was renamed to Proposal Pitching; keep old links working.
    return [{ source: "/chatgpt-mentions", destination: "/proposal-pitching", permanent: false }];
  },
};

export default nextConfig;
