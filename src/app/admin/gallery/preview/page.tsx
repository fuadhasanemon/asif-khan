import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { TalksAndEvents } from "@/components/sections/TalksAndEvents"
import { isSignedIn } from "@/lib/admin/session"
import { previewKey } from "@/lib/admin/preview-key"
import { readGallery } from "@/lib/gallery/store"

export const metadata: Metadata = { title: "Preview: Talks & Events" }

export default function GalleryPreviewPage() {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <Preview />
    </Suspense>
  )
}

/** The page as visitors would see it, for the signed-in admin, whether or not it is public. */
async function Preview() {
  await connection()
  if (!(await isSignedIn())) return <LoginForm next="gallery" />
  const { photos, visibility } = await readGallery()
  return (
    <>
      <p className="admin-note">
        Preview. {visibility === "everyone" && photos.length ? "Everyone can see this page." : "Only you can see this page."}{" "}
        <Link href="/admin/gallery">Back to the photos</Link>
      </p>
      <div className="ev-preview">
        <TalksAndEvents photos={photos} previewKey={previewKey("gallery")} />
      </div>
    </>
  )
}
