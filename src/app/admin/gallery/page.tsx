import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"

import { LoginForm } from "@/components/admin/AdminForms"
import { GalleryManager } from "@/components/admin/GalleryManager"
import { isSignedIn } from "@/lib/admin/session"
import { previewKey } from "@/lib/admin/preview-key"
import { galleryDir, readGallery } from "@/lib/gallery/store"

export const metadata: Metadata = { title: "Talks & Events photos" }

export default function GalleryAdminPage() {
  return (
    <Suspense fallback={<p className="admin-muted">Loading…</p>}>
      <Manage />
    </Suspense>
  )
}

async function Manage() {
  await connection()
  if (!(await isSignedIn())) return <LoginForm next="gallery" />
  return (
    <>
      <p className="admin-crumbs">
        <Link href="/admin">Admin</Link>
      </p>
      <h1 className="admin-h1">Talks &amp; Events photos</h1>
      {galleryDir() ? (
        <GalleryManager gallery={await readGallery()} previewKey={previewKey("gallery")} />
      ) : (
        <p className="admin-note is-warn">Photo storage is not set up on this server. deploy/deploy.sh sets GALLERY_DIR on the next deploy.</p>
      )}
    </>
  )
}
