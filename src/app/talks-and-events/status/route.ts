import { connection } from "next/server"

import { galleryIsPublic } from "@/lib/gallery/store"

/** Tells GalleryLink whether there is a page to link to. */
export async function GET() {
  await connection()
  return Response.json({ public: await galleryIsPublic() }, { headers: { "Cache-Control": "no-store" } })
}
