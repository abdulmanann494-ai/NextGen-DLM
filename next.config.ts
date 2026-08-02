import type { NextConfig } from "next";

const oracleServerBuild = process.env.NEXTGEN_DEPLOY_TARGET === "oracle";
const cloudflareServerBuild = process.env.NEXTGEN_DEPLOY_TARGET === "cloudflare";

const nextConfig: NextConfig = {
  /* Keep the proven static export for Hostinger while allowing the same source
     to run as a self-contained Next.js server on the Oracle VPS or as a
     Workers/Vinext server with D1 and R2 bindings. */
  ...(cloudflareServerBuild ? {} : { output: oracleServerBuild ? "standalone" : "export" }),
};

export default nextConfig;
