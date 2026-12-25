import { Suspense } from "react"
import Link from "next/link"
import { CvBand } from "@/components/site/CvBand"
import { getRequest } from "@/lib/cv-store"
export const metadata = { title: "CV request status", robots: { index: false, follow: false }, referrer: "no-referrer" as const }
async function Status({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams
  const request = await getRequest(token)
  if (!request || request.expires < Date.now()) return <p>This request link is invalid or expired. <Link href="/cv/request">Submit a new request</Link>.</p>
  if (request.status === "approved") return <p>Your request is approved. <a className="btn btn-signal" href={`/cv/file?token=${token}`}>Download CV PDF</a></p>
  if (request.status === "denied") return <p>Your request was not approved.</p>
  return <p>Your request is pending review. Save this page and return to check its status.</p>
}
export default function StatusPage(props: { searchParams: Promise<{ token?: string }> }) {
  return <article><CvBand title="CV request status" /><div className="wrap cv-page"><Suspense fallback={<p>Loading…</p>}><Status {...props} /></Suspense></div></article>
}
