import { authorizedPdf } from "@/lib/cv-store"
export async function GET(req: Request) {
  const bytes = await authorizedPdf(new URL(req.url).searchParams.get("token") ?? "")
  if (!bytes) return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } })
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="Md-Asif-Khan-CV.pdf"',
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  } })
}
