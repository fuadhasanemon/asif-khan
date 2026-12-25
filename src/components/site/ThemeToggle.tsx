"use client"

import { useEffect, useSyncExternalStore } from "react"

import { THEME_CHROME, THEME_EVENT, THEME_KEY, type Theme } from "@/lib/theme"

const read = (): Theme => (document.documentElement.dataset.theme === "night" ? "night" : "day")

function subscribe(changed: () => void) {
  // Another tab made the choice.
  const stored = (e: StorageEvent) => {
    if (e.key !== THEME_KEY || (e.newValue !== "day" && e.newValue !== "night")) return
    document.documentElement.dataset.theme = e.newValue
    window.dispatchEvent(new Event(THEME_EVENT))
  }
  window.addEventListener(THEME_EVENT, changed)
  window.addEventListener("storage", stored)
  return () => {
    window.removeEventListener(THEME_EVENT, changed)
    window.removeEventListener("storage", stored)
  }
}

export function useTheme() {
  return useSyncExternalStore(subscribe, read, () => "day" as Theme)
}

function choose(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
  window.dispatchEvent(new Event(THEME_EVENT))
}

const Sun = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M3.05 12.95l1.06-1.06M11.89 4.11l1.06-1.06" />
  </svg>
)
const Moon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1Z" />
  </svg>
)

/** The site-wide day and night switch, the same two-part control the dataset explorers use. */
export function ThemeToggle() {
  const theme = useTheme()
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_CHROME[theme])
  }, [theme])

  return (
    <div className="theme-toggle" role="group" aria-label="Color theme">
      <button type="button" aria-pressed={theme === "day"} onClick={() => choose("day")}>
        <Sun />
        <span>Day</span>
      </button>
      <button type="button" aria-pressed={theme === "night"} onClick={() => choose("night")}>
        <Moon />
        <span>Night</span>
      </button>
    </div>
  )
}
