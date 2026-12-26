import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "exceljs", "xlsx"],
  experimental: {
    middlewareClientMaxBodySize: "100mb",
  },
};

export default nextConfig;
