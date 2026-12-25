import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-XSS-Protection", value: "1; mode=block" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' http://localhost:8000 ws://localhost:8000",
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: { ignoreBuildErrors: true },
  turbopack: {},
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };
    config.module.rules.push({
      test: /\.wasm$/,
      type: "asset/resource",
    });
    return config
  },
  async headers() {
    return [
      ...securityHeaders.map((h) => ({ source: "/(.*)", headers: [h] })),
      {
        source: "/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ]
  },
  // Dev/preview proxy: public/runtime-config.js defaults to a RELATIVE /api/v1,
  // which production nginx proxies to the backend. In sandboxes/dev machines with
  // no nginx, set ZENOVA_DEV_PROXY=1 (and optionally ZENOVA_BACKEND_URL) to have
  // Next.js proxy /api/v1/* to the backend directly. Off by default.
  async rewrites() {
    if (process.env.ZENOVA_DEV_PROXY !== "1") return []
    const backend = process.env.ZENOVA_BACKEND_URL || "http://127.0.0.1:8000"
    return [
      { source: "/api/v1", destination: `${backend}/api/v1` },
      { source: "/api/v1/:path*", destination: `${backend}/api/v1/:path*` },
    ]
  },
};

export default nextConfig;
