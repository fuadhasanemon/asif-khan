import { join } from "node:path"
import type { NextConfig } from "next"

import { checkContent } from "./src/lib/content-check"

// Validate content/*.json before anything renders: errors fail `next build` and
// `next dev`; TODO profile links and missing abstracts are printed as warnings.
checkContent(join(process.cwd(), "content"))

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_YEAR: String(new Date().getFullYear()) },
  cacheComponents: true,
  // Visitor statistics live behind the admin sign-in (see ANALYTICS.md).
  async redirects() {
    return [
      { source: "/stats", destination: "/admin/stats", permanent: false },
      { source: "/stats/asifkhan.net", destination: "/admin/stats", permanent: false },
    ]
  },
  async rewrites() {
    return ["bangladesh_elections", "numbering_the_dead_1971"].map((slug) => ({ source: `/project/${slug}`, destination: `/project/${slug}/index.html` }))
  },
  // The admin panel uploads the CV PDF (≤ 8 MB) through a server action.
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

}

export default nextConfig
