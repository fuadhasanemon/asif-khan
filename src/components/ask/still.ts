import { useSyncExternalStore } from "react"

import { useMotionPaused } from "@/components/motion/MotionToggle"

const REDUCED = "(prefers-reduced-motion: reduce)"
const useReducedMotion = () =>
  useSyncExternalStore(
    (changed) => {
      const query = matchMedia(REDUCED)
      query.addEventListener("change", changed)
      return () => query.removeEventListener("change", changed)
    },
    () => matchMedia(REDUCED).matches,
    () => false,
  )

/** True when nothing should move: the visitor paused motion here, or asks for less of it everywhere. */
export function useStill() {
  const reduced = useReducedMotion()
  return useMotionPaused() || reduced
}
