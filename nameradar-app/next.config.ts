import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds the demo-capable static site that is published at sogz.cc/nameradar.
// Without it, `next build && next start` serves the same frontend from a Node host.
const isExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const config: NextConfig = {
  basePath,
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
  ...(isExport ? { output: "export" as const } : {}),
};

export default config;
