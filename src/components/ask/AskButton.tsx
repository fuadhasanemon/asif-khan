"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { ASK_PATH } from "@/lib/ask/model"

import { startCatch, type Catch } from "./catch"
import { Avatar } from "./Mark"
import { useStill } from "./still"

/**
 * The way to the assistant, shown only while it is open to visitors: its face in
 * a round window, catching what falls. The link says which page it was pressed on,
 * so "this paper" can be understood there.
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
      <Game />
      <span className="ask-tag">Ask {name}</span>
    </Link>
  )
}

function Game() {
  const scene = useRef<HTMLSpanElement>(null)
  const game = useRef<Catch>(null)
  const still = useStill()
  useEffect(() => {
    const running = startCatch(scene.current!, still)
    game.current = running
    return () => running.stop()
  }, [still])
  return (
    <span ref={scene} className="ask-window" aria-hidden="true" onPointerEnter={() => game.current?.toss()}>
      <svg className="ask-falling" viewBox="0 0 100 100">
        <path />
        <path />
        <path />
      </svg>
      <span className="ask-face">
        <Avatar />
      </span>
    </span>
  )
}
