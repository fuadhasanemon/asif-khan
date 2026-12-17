"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { createRequest } from "@/lib/cv-store"

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  affiliation: z.string().trim().min(2).max(200),
  email: z.email().max(254),
  reason: z.string().trim().min(10).max(1500),
})
export type RequestState = { error?: string }
export async function requestCv(_prev: RequestState, form: FormData): Promise<RequestState> {
  if (form.get("website")) return { error: "Unable to submit request." }
  const result = schema.safeParse(Object.fromEntries(["name", "affiliation", "email", "reason"].map(k => [k, String(form.get(k) ?? "").trim()])))
  if (!result.success) return { error: "Enter your name, affiliation, valid email and a reason of at least 10 characters." }
  let token: string
  try { token = await createRequest(result.data) }
  catch { return { error: "Requests are temporarily unavailable. Please try again later." } }
  redirect("/cv/status?token=" + token)
}
