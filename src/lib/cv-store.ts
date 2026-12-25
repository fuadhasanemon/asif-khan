import "server-only"
import { randomBytes, createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, writeFile, readdir, rename, rm, stat } from "node:fs/promises"
import { join, isAbsolute } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import sharp from "sharp"

const run = promisify(execFile)
const lifetime = 7 * 24 * 60 * 60 * 1000
function root() {
  const configured = process.env.CV_DATA_DIR
  if (configured && isAbsolute(configured)) return configured
  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") return join(process.cwd(), ".local-data", "cv")
  throw new Error("CV_DATA_DIR must point to a private persistent directory.")
}
async function directory(name: string) {
  const path = join(root(), name)
  await mkdir(path, { recursive: true, mode: 0o700 })
  return path
}
const hash = (token: string) => createHash("sha256").update(token).digest("hex")
export type CvRequest = {
  id: string; name: string; affiliation: string; email: string; reason: string
  created: number; status: "pending" | "approved" | "denied"; expires: number
}
async function saveRequest(item: CvRequest) {
  const dir = await directory("requests")
  const tmp = join(dir, randomUUID() + ".tmp")
  await writeFile(tmp, JSON.stringify(item), { mode: 0o600 })
  await rename(tmp, join(dir, item.id + ".json"))
}
export async function createRequest(fields: Pick<CvRequest, "name" | "affiliation" | "email" | "reason">) {
  const token = randomBytes(32).toString("hex")
  const now = Date.now()
  await saveRequest({ ...fields, id: hash(token), created: now, expires: now + lifetime, status: "pending" })
  return token
}
export async function getRequest(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null
  return readRequestId(hash(token))
}
async function readRequestId(id: string): Promise<CvRequest | null> {
  if (!/^[a-f0-9]{64}$/.test(id)) return null
  try { return JSON.parse(await readFile(join(root(), "requests", id + ".json"), "utf8")) as CvRequest }
  catch { return null }
}
export async function listRequests() {
  const dir = await directory("requests")
  const files = await readdir(dir)
  const rows = await Promise.all(files.filter(f => /^[a-f0-9]{64}\.json$/.test(f)).map(f => readRequestId(f.slice(0, -5))))
  return rows.filter((r): r is CvRequest => !!r).sort((a,b) => b.created - a.created)
}
export async function decideRequest(id: string, status: "approved" | "denied") {
  const item = await readRequestId(id)
  if (!item || item.expires < Date.now()) throw new Error("Request has expired or was not found.")
  await saveRequest({ ...item, status })
}
export async function installCv(bytes: Buffer) {
  const dir = await directory("versions")
  const version = randomUUID()
  const dest = join(dir, version)
  await mkdir(dest, { mode: 0o700 })
  try {
    await writeFile(join(dest, "cv.pdf"), bytes, { mode: 0o600 })
    await run(process.execPath, [join(process.cwd(), "scripts", "render-cv.mjs"), join(dest, "cv.pdf"), dest], { timeout: 90000, maxBuffer: 1024 * 1024 })
    const pages = (await readdir(dest)).filter(f => /^page-\d+\.png$/.test(f)).length
    if (!pages) throw new Error("No pages could be rendered.")
    const pointer = join(root(), randomUUID() + ".tmp")
    await writeFile(pointer, JSON.stringify({ version, pages, updated: new Date().toISOString() }), { mode: 0o600 })
    await rename(pointer, join(root(), "current.json"))
  } catch (error) {
    await rm(dest, { recursive: true, force: true })
    throw error
  }
}
export async function currentCv() {
  try {
    const value = JSON.parse(await readFile(join(root(), "current.json"), "utf8")) as { version: string; pages: number; updated?: string }
    if (!/^[a-f0-9-]{36}$/.test(value.version) || !Number.isSafeInteger(value.pages) || value.pages < 1) return null
    const dir = join(root(), "versions", value.version)
    return { version: value.version, pages: value.pages, dir, updated: await uploadedAt(dir, value.updated) }
  } catch { return null }
}
/** When the PDF was uploaded. CVs stored before the date was recorded use the file's own time. */
async function uploadedAt(dir: string, recorded?: string) {
  const date = new Date(recorded ?? NaN)
  if (!Number.isNaN(date.getTime())) return date
  try { return (await stat(join(dir, "cv.pdf"))).mtime } catch { return null }
}
const pictures = new Map<string, Promise<Buffer | null>>()
/** One page as a lossless WebP: the same pixels as the stored PNG in about a third of the bytes. */
export async function readCvPage(page: number) {
  const cv = await currentCv()
  if (!cv || !Number.isSafeInteger(page) || page < 1 || page > cv.pages) return null
  for (const path of pictures.keys()) if (!path.startsWith(cv.dir)) pictures.delete(path)
  const path = join(cv.dir, "page-" + String(page) + ".png")
  let picture = pictures.get(path)
  if (!picture) {
    picture = readFile(path).then(png => sharp(png).webp({ lossless: true }).toBuffer()).catch(() => null)
    pictures.set(path, picture)
    // A failed read is tried again next time.
    void picture.then(bytes => { if (!bytes) pictures.delete(path) })
  }
  return picture
}
export async function authorizedPdf(token: string) {
  const request = await getRequest(token)
  const cv = await currentCv()
  if (!request || request.status !== "approved" || request.expires < Date.now() || !cv) return null
  return readFile(join(cv.dir, "cv.pdf"))
}
