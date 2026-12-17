import { pdfToPng } from "pdf-to-png-converter"
import { createCanvas, loadImage } from "@napi-rs/canvas"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"

// Run in a separate process so a failed PDF render cannot stop the web app.
const [input, output] = process.argv.slice(2)
if (!input || !output) throw new Error("Provide a PDF and output directory.")
const pages = await pdfToPng(input, {
  viewportScale: 2,
  maxInputBytes: 8 * 1024 * 1024,
  verbosityLevel: 0,
})
if (!pages.length || pages.length > 30) throw new Error("Expected 1–30 CV pages.")
for (const page of pages) {
  if (!page.content) throw new Error("Could not render a CV page.")
  const source = await loadImage(page.content)
  const canvas = createCanvas(source.width, source.height)
  const ctx = canvas.getContext("2d")
  ctx.drawImage(source, 0, 0)
  ctx.save()
  ctx.translate(source.width / 2, source.height / 2)
  ctx.rotate(-Math.PI / 7)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `italic ${Math.round(source.width * 0.055)}px Georgia, serif`
  ctx.fillStyle = "rgba(20, 51, 46, 0.105)"
  ctx.fillText("Md. Asif Khan", 0, 0)
  ctx.restore()
  await writeFile(join(output, `page-${page.pageNumber}.png`), canvas.toBuffer("image/png"), { mode: 0o600 })
}
