import { existsSync } from "node:fs";
import type { NextConfig } from "next";

// The browser calls /api on this server, which passes it on, so no CORS is needed.
// The address is fixed when the app is built.
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";

// The read-only demo serves saved files and has no API to pass calls to.
const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
if (DEMO && !existsSync("public/demo/cases.json")) {
  throw new Error("No saved demo cases. Run `python -m app.export_demo` in backend first.");
}

const config: NextConfig = {
  output: "standalone",
  async rewrites() {
    return DEMO ? [] : [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default config;
