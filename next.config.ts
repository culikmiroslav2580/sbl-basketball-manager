import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/online/:path*",
      headers: [
        {key:"Cache-Control",value:"private, no-store"},
        {key:"Referrer-Policy",value:"strict-origin"},
        {key:"X-Frame-Options",value:"DENY"},
        {key:"Content-Security-Policy",value:"frame-ancestors 'none'; form-action 'self'; base-uri 'self'"},
      ],
    }];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
