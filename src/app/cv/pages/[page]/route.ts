import { readCvPage } from "@/lib/cv-store"
export async function GET(_req: Request, { params }: { params: Promise<{ page: string }> }) {
  const { page } = await params
  const bytes = await readCvPage(Number(page))
  if (!bytes) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } })
}
