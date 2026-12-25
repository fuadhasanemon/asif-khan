import { gunzipSync } from "node:zlib"

import { validPreviewKey } from "@/lib/admin/preview-key"
import { json } from "@/lib/ask/request"
import { loadPart } from "@/lib/ask/texts"

const MAX_SENT = 2_000_000
const MAX_UNPACKED = 12_000_000

/**
 * Takes the assistant's full texts in gzipped parts, from a script that holds
 * an hour-long key from /admin/ask/library. Outside /admin, where Nginx allows
 * too few requests a minute.
 */
export async function POST(req: Request) {
  if (!validPreviewKey("texts", req.headers.get("x-library-key"))) return json({ error: "Not found" }, 404)
  const query = new URL(req.url).searchParams
  const [part, of] = [Number(query.get("part")), Number(query.get("of"))]
  const batch = query.get("batch") ?? ""
  if (!/^[\w-]{1,40}$/.test(batch) || !Number.isInteger(part) || !Number.isInteger(of) || part < 1 || part > of) return json({ error: "Say which part this is." }, 400)
  if (Number(req.headers.get("content-length") ?? Infinity) > MAX_SENT) return json({ error: "This part is too large." }, 413)
  try {
    const lines = gunzipSync(await req.arrayBuffer(), { maxOutputLength: MAX_UNPACKED }).toString("utf8")
    const problem = loadPart(batch, part, of, lines)
    return problem ? json({ error: problem }, 400) : json({ loaded: part, of })
  } catch (e) {
    console.error("Texts not loaded:", (e as Error).message)
    return json({ error: "This part could not be loaded." }, 400)
  }
}
