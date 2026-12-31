import type { NextConfig } from "next";

const config: NextConfig = { 
  transpilePackages: ["@mc/db", "@mc/messages", "@mc/queue"],
  serverExternalPackages: ["bullmq"],
};

export default config;
