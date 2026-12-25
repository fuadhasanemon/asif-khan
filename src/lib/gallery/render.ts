import "server-only"

import { WIDTHS } from "./model"

const FORMATS = ["jpeg", "png", "webp", "avif"]

/**
 * Turns an uploaded photo into the WebP files the site serves. The files are
 * new images: location, camera details and every other hidden tag stay behind,
 * and the upload itself is not kept. Returns null when it isn't a usable photo.
 */
export async function renderPhoto(upload: Buffer) {
  // Loaded only here, so a problem with the image library can never affect the public site.
  const { default: sharp } = await import("sharp")
  // One photo at a time in little memory: PM2 restarts the site above 512 MB.
  sharp.concurrency(1)
  sharp.cache(false)
  const open = () => sharp(upload, { limitInputPixels: 60_000_000 })
  try {
    const meta = await open().metadata()
    if (!FORMATS.includes(meta.format ?? "")) return null
    const sideways = (meta.orientation ?? 1) >= 5
    const full = sideways ? meta.height : meta.width
    const widths = [...new Set(WIDTHS.map((w) => Math.min(w, full)))]
    const files = []
    let size = { width: 0, height: 0 }
    for (const width of widths) {
      // autoOrient applies the camera's rotation tag before the tag is dropped; colours become sRGB.
      const { data, info } = await open().autoOrient().resize({ width }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true })
      files.push({ width, bytes: data })
      size = { width: info.width, height: info.height }
    }
    return { ...size, files }
  } catch (e) {
    console.error("Photo not readable:", (e as Error).message)
    return null
  }
}
