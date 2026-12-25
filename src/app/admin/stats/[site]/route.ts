import { isSignedIn } from "@/lib/admin/session"
import { readStatsReport } from "@/lib/admin/stats"

const PRIVATE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
}

const PROBLEM = {
  missing: "There is no visitor report for this site on the server yet. See ANALYTICS.md: run `sudo /usr/local/bin/build-stats`.",
  unreadable: "The visitor report exists, but the website is not allowed to read it. See ANALYTICS.md.",
}

/** The nightly GoAccess report built from the Nginx logs, behind the admin sign-in. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/stats/[site]">) {
  if (!(await isSignedIn())) return new Response(null, { status: 303, headers: { ...PRIVATE, Location: "/admin" } })

  const report = await readStatsReport((await ctx.params).site)
  if (!report.ok) {
    return new Response(PROBLEM[report.reason], {
      status: report.reason === "missing" ? 404 : 500,
      headers: { ...PRIVATE, "Content-Type": "text/plain; charset=utf-8" },
    })
  }
  return new Response(new Uint8Array(report.html), {
    headers: {
      ...PRIVATE,
      "Content-Type": "text/html; charset=utf-8",
      "Last-Modified": report.updated.toUTCString(),
      // The report shows text sent by visitors (addresses, referrers). Its scripts
      // run in a sandbox, cut off from the admin session and the rest of the site.
      "Content-Security-Policy": "sandbox allow-scripts; frame-ancestors 'none'",
    },
  })
}
