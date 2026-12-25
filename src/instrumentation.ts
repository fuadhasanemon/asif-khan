/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  // Loaded here so a problem with the assistant's storage can never stop the site from starting.
  try {
    const { startUpkeep } = await import("@/lib/ask/upkeep")
    startUpkeep()
  } catch (e) {
    console.error("Assistant upkeep did not start:", (e as Error).message)
  }
}
