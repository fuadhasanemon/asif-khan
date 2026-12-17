"use client"

import { useEffect, useState } from "react"

export function CvViewer({ pages, version }: { pages: number; version: string }) {
  const [covered, setCovered] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "PrintScreen") {
        setCovered(true)
        clearTimeout(timer)
        timer = setTimeout(() => setCovered(false), 1500)
      }
      if ((event.ctrlKey || event.metaKey) && ["p", "s"].includes(event.key.toLowerCase())) event.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      clearTimeout(timer)
    }
  }, [])
  return <div className={"cv-pages cv-viewer" + (covered ? " cv-covered" : "")}
    onContextMenu={event => event.preventDefault()}
    onCopy={event => event.preventDefault()}
    onDragStart={event => event.preventDefault()}>
    {Array.from({ length: pages }, (_, i) => <div className="cv-sheet" key={i}>
      {/* The public reading copy is an image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/cv/pages/${i + 1}?v=${version}`} alt={`CV page ${i + 1}`} draggable={false} />
      <span className="cv-watermark" aria-hidden="true">Md. Asif Khan · CV</span>
    </div>)}
  </div>
}
