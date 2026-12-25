"use client"

import { useActionState } from "react"
import { requestCv } from "@/app/cv/actions"

export function CvRequestForm() {
  const [state, action, pending] = useActionState(requestCv, {})
  return <form action={action} className="cv-form">
    <label>Full name<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
    <label>Affiliation<input name="affiliation" required minLength={2} maxLength={200} autoComplete="organization" /></label>
    <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label>Reason for requesting the CV<textarea name="reason" required minLength={10} maxLength={1500} rows={4} /></label>
    <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
    <p>Your information will be used to review this request.</p>
    {state.error && <p role="alert">{state.error}</p>}
    <button className="btn btn-signal" disabled={pending}>{pending ? "Submitting…" : "Submit request"}</button>
  </form>
}
