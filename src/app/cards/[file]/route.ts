import datasets from "@content/projects.json"

import { publicationById, site } from "@/lib/content"
import { publicationCard } from "@/lib/og"
import { ME } from "@/lib/schemas"

/** Link preview images for the dataset explorers: /cards/<dataset id>.png */
export function generateStaticParams() {
  return datasets.map((d) => ({ file: `${d.id}.png` }))
}

export async function GET(_request: Request, { params }: RouteContext<"/cards/[file]">) {
  const { file } = await params
  const dataset = datasets.find((d) => `${d.id}.png` === file)
  const p = dataset && publicationById.get(dataset.publication)
  if (!p) return new Response("Not found", { status: 404 })
  return publicationCard({
    kind: p.kindLabel,
    status: p.status,
    year: p.year,
    title: p.title,
    authorsPre: p.authorsPre,
    authorsPost: p.authorsPost,
    me: ME,
    venue: p.venueLine,
    domain: new URL(site.domain).host,
  })
}
