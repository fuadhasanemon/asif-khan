import { isSignedIn } from "@/lib/admin/session"
import { readReport } from "@/lib/ask/launch-run"

/** The latest answers to the launch questions, as a JSON file. */
export async function GET() {
  if (!(await isSignedIn())) return new Response("Sign in at /admin first.", { status: 401 })
  const report = await readReport()
  if (!report) return new Response("The questions have not been asked yet.", { status: 404 })
  return new Response(JSON.stringify(report, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="ask-the-record-tests-${report.started.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  })
}
