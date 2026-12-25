import { mkdir, readFile, writeFile, rename, readdir } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { isAbsolute, join, resolve } from "node:path"
import { execFileSync } from "node:child_process"

const root = process.env.CV_DATA_DIR
const input = process.argv[2]
if (!root || !isAbsolute(root) || !input) throw new Error("Set CV_DATA_DIR to an absolute private persistent directory and pass the PDF path.")
const bytes = await readFile(input)
if (bytes.length > 8 * 1024 * 1024 || bytes.subarray(0,5).toString() !== "%PDF-") throw new Error("Expected a PDF up to 8 MB.")
const version = randomUUID()
const dest = join(root, "versions", version)
await mkdir(dest, { recursive: true, mode: 0o700 })
await writeFile(join(dest, "cv.pdf"), bytes, { mode: 0o600 })
execFileSync(process.execPath, [resolve("scripts/render-cv.mjs"), join(dest, "cv.pdf"), dest], { timeout: 90000 })
const pages = (await readdir(dest)).filter(f => /^page-\d+\.png$/.test(f)).length
if (!pages) throw new Error("No pages rendered.")
const tmp = join(root, randomUUID() + ".tmp")
await writeFile(tmp, JSON.stringify({ version, pages, updated: new Date().toISOString() }), { mode: 0o600 })
await rename(tmp, join(root, "current.json"))
console.log(`CV installed with ${pages} pages.`)
