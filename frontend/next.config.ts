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
      "connect-src 'self' http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*",
      "frame-ancestors 'none'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: __dirname,
  // tsc --noEmit is clean on source (verified 2026-10-10), so the build no
  // longer needs to suppress TypeScript errors — type regressions now fail
  // the build instead of shipping silently.
  typescript: { ignoreBuildErrors: false },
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
  async rewrites() {
    // Dev-only API proxy: lets `next dev` serve the same "/api/v1" origin-relative
    // contract that nginx provides in production (compose sets ZENOVA_API_URL for
    // middleware; browsers here hit the Next server, which forwards to the backend).
    const target = process.env.ZENOVA_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1"
    if (process.env.NODE_ENV === "production") return []
    return [{ source: "/api/v1/:path*", destination: `${target}/:path*` }]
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
};

export default nextConfig;
