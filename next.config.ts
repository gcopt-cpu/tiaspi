import type { NextConfig } from "next";

// Static export: the app is fully local and offline-first (DECISIONS D-15, D-20).
// Cache Components and Partial Prefetching are not supported with static export.
const nextConfig: NextConfig = {
  output: "export",
  // GitHub Pages serves the site below /<repo>; set NEXT_PUBLIC_BASE_PATH=/tiaspi for that build
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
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
