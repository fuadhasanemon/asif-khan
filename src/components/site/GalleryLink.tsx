"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { GALLERY_PATH, GALLERY_TITLE } from "@/lib/gallery/model"

/**
 * Footer link to Talks & Events, shown only while that page is public. Asked
 * from the browser so every page stays prerendered and the admin switch needs
 * no rebuild.
 */
export function GalleryLink() {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    fetch(`${GALLERY_PATH}/status`)
      .then((r) => r.json())
      .then((s: { public?: boolean }) => setShown(s.public === true))
      .catch(() => {})
  }, [])
  return shown ? <Link href={GALLERY_PATH}>{GALLERY_TITLE}</Link> : null
}
