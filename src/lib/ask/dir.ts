import "server-only"
import { isAbsolute, join } from "node:path"

/**
 * Private files of the assistant, in a folder outside the releases (ASK_DIR).
 * The repository is public, so entries are never committed, drafts above all.
 */
export function askDir(): string | null {
  const dir = process.env.ASK_DIR
  if (dir && isAbsolute(dir)) return dir
  return process.env.NODE_ENV === "development" ? join(process.cwd(), ".local-data", "ask") : null
}
