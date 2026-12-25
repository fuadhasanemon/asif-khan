import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { currentCv } from "@/lib/cv-store"
import { CvBand } from "@/components/site/CvBand"
import { CvViewer } from "@/components/site/CvViewer"

export const metadata = { title: "Curriculum vitae" }

/** The day the current PDF was uploaded, as a reader in Illinois would write it. */
const day = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/Chicago" })

async function CvUpdated() {
  await connection()
  const cv = await currentCv()
  if (!cv?.updated) return null
  return <p className="cv-updated">CV last updated <time dateTime={cv.updated.toISOString()}>{day.format(cv.updated)}</time></p>
}
async function CvPages() {
  await connection()
  const cv = await currentCv()
  if (!cv) return <p>The CV viewer is currently unavailable.</p>
  return <CvViewer pages={cv.pages} version={cv.version} />
}
export default function CvPage() {
  return <article>
    <CvBand title="Curriculum vitae" />
    <div className="wrap cv-desk">
      <aside className="cv-note" aria-label="About this CV">
        <Suspense fallback={<p className="cv-updated" aria-hidden="true">CV last updated <span>&nbsp;</span></p>}><CvUpdated /></Suspense>
        <p>This CV may not include my most recent work. For an updated copy as a PDF, please send a request.</p>
        <Link className="btn btn-signal" href="/cv/request">Request updated CV</Link>
        <p>For the current status of each paper, see <Link href="/publications">Publications</Link>.</p>
        <p className="cv-terms">Please do not capture or reproduce this CV without permission.</p>
      </aside>
      <Suspense fallback={<div className="cv-pages"><p className="cv-sheet cv-wait">Loading CV…</p></div>}><CvPages /></Suspense>
    </div>
  </article>
}
