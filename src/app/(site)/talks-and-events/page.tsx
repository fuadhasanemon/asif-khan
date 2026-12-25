import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"

import { TalksAndEvents } from "@/components/sections/TalksAndEvents"
import { GALLERY_PATH, GALLERY_TITLE } from "@/lib/gallery/model"
import { galleryIsPublic, readGallery } from "@/lib/gallery/store"

export const metadata: Metadata = {
  title: GALLERY_TITLE,
  description: "Photographs from talks, conferences, and academic events.",
  alternates: { canonical: GALLERY_PATH },
}

export default function TalksAndEventsPage() {
  return (
    <Suspense fallback={<div className="ev-wait" />}>
      <PublicGallery />
    </Suspense>
  )
}

/** While hidden or empty, src/proxy.ts already answers 404; this check covers every other way in. */
async function PublicGallery() {
  await connection()
  if (!(await galleryIsPublic())) notFound()
  return <TalksAndEvents photos={(await readGallery()).photos} />
}
