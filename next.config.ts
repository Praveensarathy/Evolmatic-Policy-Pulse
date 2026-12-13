import type { NextConfig } from "next";

// Cache Components is switched off on purpose: every screen is per-user and behind a login.
const nextConfig: NextConfig = {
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
