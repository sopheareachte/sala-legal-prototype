import type { NextConfig } from "next";

// Static export so the prototype can be opened as plain files (no server needed).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  productionBrowserSourceMaps: process.env.SOURCEMAPS === "1",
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
