/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  trailingSlash: false,
  // Cache policy (root cause of "the owner saw no change"): Next.js marks a
  // prerendered page with `Cache-Control: s-maxage=31536000`, so a browser can
  // keep the old HTML for a year after a deploy. HTML is never cached; the
  // hashed /_next/static files are immutable.
  async headers() {
    return [
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Everything except the hashed static files (the rule above). A plain
        // "/:path*" also matches /_next/static and overwrote it to no-store.
        source: "/((?!_next/static|_next/image).*)",
        headers: [
          { key: "Cache-Control", value: "no-store, must-revalidate" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
    ]
  },
}

module.exports = nextConfig
