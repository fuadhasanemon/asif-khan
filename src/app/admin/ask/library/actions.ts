"use server"

import { revalidatePath } from "next/cache"

import { isSignedIn } from "@/lib/admin/session"
import type { WrittenDetails } from "@/lib/ask/model"
import { approveDrafts, askDir, importDrafts, removeEntry, saveEntry } from "@/lib/ask/store"

export type LibraryResult = { ok: boolean; text: string }
const no = (text: string): LibraryResult => ({ ok: false, text })

const MAX_IMPORT_BYTES = 1024 * 1024

async function apply(work: () => Promise<LibraryResult>): Promise<LibraryResult> {
  if (!(await isSignedIn())) return no("Your session ended. Sign in again.")
  if (!askDir()) return no("Storage is not set up on this server (ASK_DIR).")
  try {
    const result = await work()
    revalidatePath("/admin/ask/library")
    return result
  } catch (e) {
    console.error("Library change failed:", e)
    return no("The server could not save that. Try again.")
  }
}

export async function save(id: string | null, details: WrittenDetails, approve: boolean): Promise<LibraryResult> {
  return apply(async () => {
    const problem = await saveEntry(typeof id === "string" ? id : null, details, approve === true)
    return problem ? no(problem) : { ok: true, text: approve ? "Approved. The assistant now reads this entry." : "Saved as a draft. The assistant does not read it." }
  })
}

export async function approveMany(seen: { id: string; updated: string }[]): Promise<LibraryResult> {
  return apply(async () => {
    const list = (Array.isArray(seen) ? seen : []).map((s) => ({ id: String(s?.id), updated: String(s?.updated) }))
    if (!list.length) return no("Choose at least one draft.")
    const { approved, problems } = await approveDrafts(list)
    return { ok: !problems.length, text: [`${approved} approved.`, ...problems].join(" ") }
  })
}

export async function remove(id: string): Promise<LibraryResult> {
  return apply(async () => {
    await removeEntry(String(id))
    return { ok: true, text: "Removed." }
  })
}

export async function addDrafts(form: FormData): Promise<LibraryResult> {
  return apply(async () => {
    const file = form.get("drafts")
    if (!(file instanceof File) || !file.size) return no("Choose the drafts file first.")
    if (file.size > MAX_IMPORT_BYTES) return no("This file is larger than 1 MB.")
    let value: unknown
    try {
      value = JSON.parse(await file.text())
    } catch {
      return no("This file could not be read. Choose the .json file of drafts.")
    }
    const { added, skipped, problems } = await importDrafts(value)
    const parts = [`${added} added as ${added === 1 ? "a draft" : "drafts"}.`]
    if (skipped) parts.push(`${skipped} already here, left as ${skipped === 1 ? "it is" : "they are"}.`)
    return { ok: !problems.length, text: [...parts, ...problems].join(" ") }
  })
}
