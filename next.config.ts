import type { NextConfig } from "next";

// Cache Components is switched off on purpose: every screen is per-user and behind a login.
const nextConfig: NextConfig = {
  // Import files are uploaded to a Server Action. The app itself caps a file at 2 MB.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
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
