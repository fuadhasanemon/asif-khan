import "server-only"

import site from "@content/site.json"

import type { NewRequest } from "./db"
import { REQUESTS } from "./model"

/**
 * Emails Asif a copy of what a visitor sends through a form, by way of Resend.
 * Until a domain is verified there, Resend delivers only to the address its
 * account was opened with, which has to be the one in content/site.json.
 */
const FROM = "asifkhan.net <onboarding@resend.dev>"

export const canEmail = () => !!process.env.RESEND_API_KEY?.trim()

/** The request is already saved, so a failure here is only logged. */
export async function emailAsif(r: NewRequest): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) return
  const about = r.subject || r.details.replace(/\s+/g, " ")
  const canReply = r.email.includes("@")
  const lines = [
    REQUESTS[r.kind],
    r.name && `Name: ${r.name}`,
    `Contact: ${r.email || "none given"}`,
    r.subject && `Subject: ${r.subject}`,
    r.times && `Times: ${r.times}`,
    r.details && `\n${r.details}\n`,
    canReply ? "Reply to this email to answer the visitor." : "The visitor left no email address, so a reply to this email reaches no one.",
    `All requests: ${site.domain}/admin/ask`,
  ]
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to: [site.contact.email],
        subject: `${REQUESTS[r.kind]}: ${about.length > 90 ? `${about.slice(0, 89)}…` : about}`,
        text: lines.filter(Boolean).join("\n"),
        ...(canReply ? { reply_to: r.email } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) console.error("Request not emailed:", res.status, (await res.text()).slice(0, 300))
  } catch (e) {
    console.error("Request not emailed:", (e as Error).message)
  }
}
