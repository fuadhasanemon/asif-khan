"use server"
import { revalidatePath } from "next/cache"
import { isSignedIn } from "@/lib/admin/session"
import { decideRequest } from "@/lib/cv-store"
export async function decide(form: FormData) {
  if (!(await isSignedIn())) throw new Error("Sign in again.")
  const id = String(form.get("id") ?? "")
  const status = form.get("status")
  if (status !== "approved" && status !== "denied") throw new Error("Invalid decision.")
  await decideRequest(id, status)
  revalidatePath("/admin/cv-requests")
}
