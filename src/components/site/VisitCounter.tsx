"use client"

import { usePathname } from "next/navigation"
import { useEffect, useRef } from "react"

/** Tells the site's own server which public page was opened (see ANALYTICS.md). Sets no cookie. */
export function VisitCounter() {
  const pathname = usePathname()
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (last.current === pathname) return
    const first = last.current === null
    last.current = pathname
    if (pathname.startsWith("/admin")) return
    let from: string | undefined
    try {
      const host = first && document.referrer ? new URL(document.referrer).hostname : ""
      if (host && host !== location.hostname) from = host
    } catch {
      // No usable referrer.
    }
    navigator.sendBeacon?.("/visit", JSON.stringify({ path: pathname, from }))
  }, [pathname])
  return null
}
