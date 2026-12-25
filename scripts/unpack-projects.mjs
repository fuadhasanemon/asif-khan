import { createHash } from "node:crypto"
import { readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { inflateRawSync } from "node:zlib"

import { addDatasetHead } from "./dataset-head.mjs"

function unpackRelease(archivePath, expected, prefix, destination) {
// The release is pinned so a changed archive requires an explicit review.
const archive = readFileSync(archivePath)

if (createHash("sha256").update(archive).digest("hex") !== expected) throw new Error("Dataset release checksum mismatch")

// Read the ZIP central directory. Only the explorer's static files are served.
const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
if (end < 0) throw new Error("Invalid ZIP directory")
let offset = archive.readUInt32LE(end + 16)
const entries = archive.readUInt16LE(end + 10)


rmSync(destination, { recursive: true, force: true })
for (let i = 0; i < entries; i++) {
  if (archive.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid ZIP entry")
  const method = archive.readUInt16LE(offset + 10)
  const size = archive.readUInt32LE(offset + 20)
  const nameLength = archive.readUInt16LE(offset + 28)
  const extraLength = archive.readUInt16LE(offset + 30)
  const commentLength = archive.readUInt16LE(offset + 32)
  const local = archive.readUInt32LE(offset + 42)
  const name = archive.subarray(offset + 46, offset + 46 + nameLength).toString("utf8")
  offset += 46 + nameLength + extraLength + commentLength
  if (!name.startsWith(prefix) || name.endsWith("/")) continue
  const relative = name.slice(prefix.length)
  if (!relative || relative.split("/").some((part) => !part || part === "." || part === "..") || relative.includes("\\")) throw new Error("Unsafe ZIP path")
  if (archive.readUInt32LE(local) !== 0x04034b50) throw new Error("Invalid ZIP file header")
  const start = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28)
  const compressed = archive.subarray(start, start + size)
  const data = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed) : null
  if (!data) throw new Error("Unsupported ZIP compression")
  const file = join(destination, relative)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}

}
unpackRelease("deploy/bangladesh_elections_release.zip", "5b391e1788d00900cc771441a74d8b0ddbbb0c8070ba1494feb03c4c2f065300", "site/project/bangladesh_elections/", "public/project/bangladesh_elections")
unpackRelease("deploy/numbering_the_dead_1971_release.zip", "09f7dda56dc42a28d55198c7868ee3b2eb48763ade2744bb3b24d1b868c436c8", "site/project/numbering_the_dead_1971/", "public/project/numbering_the_dead_1971")

// The explorers are finished static pages; their search and sharing tags are added here.
const readContent = (file) => JSON.parse(readFileSync(join("content", file), "utf8"))
const site = readContent("site.json")
const publications = readContent("publications.json")
for (const dataset of readContent("projects.json")) {
  const publication = publications.find((p) => p.id === dataset.publication)
  if (!publication) throw new Error(`projects.json: ${dataset.id} names an unknown publication`)
  const folder = join("public", dataset.explorer)
  const files = readdirSync(join(folder, "data"), { recursive: true })
    .map((f) => f.split("\\").join("/"))
    .filter((f) => f.startsWith(`${dataset.doi.split("/").pop()}/`) && f.endsWith(".csv"))
    .sort()
  const page = join(folder, "index.html")
  writeFileSync(page, addDatasetHead(readFileSync(page, "utf8"), { site, dataset, publication, files }))
}
