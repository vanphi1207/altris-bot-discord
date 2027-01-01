import type { NextConfig } from "next";

const config: NextConfig = { 
  transpilePackages: ["@mc/db", "@mc/messages", "@mc/queue", "@mc/storage"],
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  serverExternalPackages: ["bullmq"],
};

export default config;
