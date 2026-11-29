import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The static portal relies on relative asset URLs (<link href="styles.css">),
  // so `/stockroom` must keep its trailing slash. Next's automatic slash
  // redirect would otherwise strip it and every asset would 404 at the root.
  skipTrailingSlashRedirect: true,
  // The PDF route reads these files from disk at request time. Without this,
  // Vercel's serverless file trace can leave them out of the deployment.
  outputFileTracingIncludes: {
    "/documents/[file]": ["./private/documents/**/*"]
  },
  async redirects() {
    // The public site is the static stockroom portal. The Next.js workspace
    // remains available at /login, /overview, /items, and the other app routes,
    // but a bare visit to the domain opens the portal.
    return [{ source: "/", destination: "/stockroom/", permanent: false }];
  },
  async rewrites() {
    // Serve the static portal's directory index. `beforeFiles` is required:
    // the public directory itself otherwise wins the filesystem check and
    // returns 404 before an `afterFiles` rewrite runs.
    return {
      beforeFiles: [
        { source: "/stockroom/", destination: "/stockroom/index.html" },
        { source: "/stockroom", destination: "/stockroom/index.html" }
      ],
      afterFiles: [],
      fallback: []
    };
  },
  async headers() {
    return [
      {
        // The physical stock register rarely changes. Cache it in the browser
        // so opening Item Master a second time is instant.
        source: "/stockroom/data/physical-stock.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400"
          }
        ]
      },
      {
        // The item catalogue is also static reference data.
        source: "/stockroom/data/item-catalogue.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400"
          }
        ]
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }
        ]
      }
    ];
  }
};

export default nextConfig;
