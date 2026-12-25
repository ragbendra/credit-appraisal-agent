import type { NextConfig } from "next";

// The browser calls /api on this server, which passes it on, so no CORS is needed.
// The address is fixed when the app is built.
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";

const config: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default config;
