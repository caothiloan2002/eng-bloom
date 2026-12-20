import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  serverExternalPackages: ["mammoth", "unpdf"],
  // ngrok forwards requests from its own domain: let Server Actions accept that origin.
  experimental: { serverActions: { bodySizeLimit: "25mb", allowedOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app", "*.ngrok.dev", "*.ngrok.io"] } },
};

export default nextConfig;
