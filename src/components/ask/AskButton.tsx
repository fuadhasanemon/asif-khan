"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { ASK_PATH } from "@/lib/ask/model"

/**
 * One quiet way to the assistant, shown only while it is open to visitors. It says
 * which page it was pressed on, so "this paper" can be understood there.
 */
export function AskButton() {
  const pathname = usePathname()
  const [name, setName] = useState("")
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    fetch(`${ASK_PATH}/status`)
      .then((r) => r.json())
      .then((s: { public?: boolean; name?: string }) => setName(s.public === true ? (s.name ?? "") : ""))
      .catch(() => {})
  }, [])
  // The home page's hero has its own controls in this corner, so the button waits until it has passed.
  useEffect(() => {
    const hero = document.getElementById("hero-name")?.closest("section")
    if (!hero) return
    const seen = new IntersectionObserver(([e]) => setCovered(e!.isIntersecting))
    seen.observe(hero)
    return () => {
      seen.disconnect()
      setCovered(false)
    }
  }, [pathname])
  if (!name || covered || pathname === ASK_PATH) return null
  return (
    <Link href={`${ASK_PATH}?from=${encodeURIComponent(pathname)}`} className="ask-button" prefetch={false}>
      Ask {name}
    </Link>
  )
}
