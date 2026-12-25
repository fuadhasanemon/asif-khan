import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { currentCv } from "@/lib/cv-store"
import { CvViewer } from "@/components/site/CvViewer"

export const metadata = { title: "View my CV" }
async function CvPages() {
  await connection()
  const cv = await currentCv()
  if (!cv) return <p>The CV viewer is currently unavailable.</p>
  return <CvViewer pages={cv.pages} version={cv.version} />
}
export default function CvPage() {
  return <article className="wrap cv-page">
    <h1>View my CV</h1>
    <p>Please do not capture or reproduce this CV without permission. To obtain the PDF, <Link href="/cv/request">request download access</Link>.</p>
    <p>For the current status of each paper, see <Link href="/publications">Publications</Link>.</p>
    <Suspense fallback={<p>Loading CV…</p>}><CvPages /></Suspense>
  </article>
}
