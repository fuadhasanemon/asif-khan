"use client"

import { useEffect, useState } from "react"

import { useMotionPaused } from "@/components/motion/MotionToggle"

const messages = [
  { lang: "en", text: "Thank you for visiting my work." },
  { lang: "bn", text: "আমার কাজ দেখতে আসার জন্য আপনাকে ধন্যবাদ।" },
  { lang: "hi", text: "मेरे काम को देखने के लिए धन्यवाद।" },
  { lang: "ur", text: "میرے کام کو دیکھنے کے لیے آپ کا شکریہ۔" },
  { lang: "ar", text: "شكرًا لزيارة أعمالي." },
  { lang: "es", text: "Gracias por visitar mi trabajo." },
  { lang: "fr", text: "Merci d’avoir découvert mon travail." },
]

/** A quiet footer message that respects the site's motion preference. */
export function ThankYou() {
  const paused = useMotionPaused()
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    let timer: ReturnType<typeof setInterval> | undefined
    const update = () => {
      clearInterval(timer)
      if (!paused && !reduced.matches) {
        timer = setInterval(() => setIndex((i) => (i + 1) % messages.length), 6000)
      }
    }
    update()
    reduced.addEventListener("change", update)
    return () => {
      clearInterval(timer)
      reduced.removeEventListener("change", update)
    }
  }, [paused, index])

  const message = messages[index] ?? messages[0]!
  return (
    <button type="button" className="thank-you" onClick={() => setIndex((i) => (i + 1) % messages.length)} aria-label={`Next language. Current language: ${["English", "Bangla", "Hindi", "Urdu", "Arabic", "Spanish", "French"][index]}`} title="Click for the next language">
      <span className="sr">Thank you for visiting my work.</span>
      <span key={message.lang} lang={message.lang} dir="auto" aria-hidden="true" className="thank-you-text">
        {message.text}
      </span>
    </button>
  )
}
