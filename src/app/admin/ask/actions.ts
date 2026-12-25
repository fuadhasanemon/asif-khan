"use server"

import { revalidatePath } from "next/cache"

import { isSignedIn } from "@/lib/admin/session"
import { deleteChat, deleteRequest, markRequest } from "@/lib/ask/db"
import { hasApiKey } from "@/lib/ask/engine"
import { startTests } from "@/lib/ask/launch-run"
import { greetingText, isAnswerModel } from "@/lib/ask/model"
import { MAX_GREETING, MAX_NAME, saveSettings, type Visibility } from "@/lib/ask/settings"
import { askDir } from "@/lib/ask/store"

/** What went wrong, or null when it worked. */
export type DeskResult = string | null

async function apply(work: () => Promise<DeskResult> | DeskResult): Promise<DeskResult> {
  if (!(await isSignedIn())) return "Your session ended. Sign in again."
  if (!askDir()) return "Storage is not set up on this server (ASK_DIR)."
  try {
    const problem = await work()
    if (problem) return problem
  } catch (e) {
    console.error("Assistant change failed:", e)
    return "The server could not do that. Try again."
  }
  revalidatePath("/admin/ask")
  revalidatePath("/admin")
  return null
}

export async function openTo(visibility: Visibility): Promise<DeskResult> {
  return apply(async () => {
    if (visibility === "everyone" && !hasApiKey()) return "The assistant has no API key yet, so it can't open to visitors."
    // Anything unexpected hides the page.
    await saveSettings({ visibility: visibility === "everyone" ? "everyone" : "me" })
    return null
  })
}

export async function chooseModel(model: string): Promise<DeskResult> {
  return apply(async () => {
    if (!isAnswerModel(model)) return "Choose one of the models in the list."
    await saveSettings({ model })
    return null
  })
}

export async function removeChat(id: string): Promise<DeskResult> {
  return apply(() => {
    deleteChat(String(id))
    return null
  })
}

export async function rename(name: string, greeting: string): Promise<DeskResult> {
  return apply(async () => {
    const [n, g] = [String(name).trim(), String(greeting).trim()]
    if (!n || n.length > MAX_NAME) return `Give a name of up to ${MAX_NAME} characters.`
    if (!g || greetingText(g, n).length > MAX_GREETING) return `Give a greeting of up to ${MAX_GREETING} characters.`
    await saveSettings({ name: n, greeting: g })
    return null
  })
}

export async function setDone(id: number, done: boolean): Promise<DeskResult> {
  return apply(() => {
    markRequest(Number(id), done === true)
    return null
  })
}

export async function removeRequest(id: number): Promise<DeskResult> {
  return apply(() => {
    deleteRequest(Number(id))
    return null
  })
}

export async function runTests(): Promise<DeskResult> {
  return apply(() => (hasApiKey() ? startTests() : "The assistant has no API key yet."))
}
