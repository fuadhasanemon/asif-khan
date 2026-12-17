import { join } from "node:path"
import type { NextConfig } from "next"

import { checkContent } from "./src/lib/content-check"

// Validate content/*.json before anything renders: errors fail `next build` and
// `next dev`; TODO profile links and missing abstracts are printed as warnings.
checkContent(join(process.cwd(), "content"))

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_YEAR: String(new Date().getFullYear()) },
  cacheComponents: true,
  async rewrites() {
    return [{ source: "/project/bangladesh_elections", destination: "/project/bangladesh_elections/index.html" }]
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
