import { apa } from "@/lib/citations"
import { publications, sections } from "@/lib/content"
import { searchText } from "@/lib/publication"
import type { Segment } from "@/components/viz/CompositionBar"

import { PublicationExplorer } from "./PublicationExplorerClient"
import type { PublicationListItem } from "./PublicationList"
import { SectionHead } from "./SectionHead"

export function publicationListItems(): PublicationListItem[] {
  return publications.map((p) => ({
    id: p.id,
    type: p.type,
    year: p.year ?? "",
    title: p.title,
    href: p.href,
    authorsPre: p.authorsPre,
    authorsPost: p.authorsPost,
    venueLine: p.venueLine,
    status: p.status,
    statusClass: p.statusClass,
    doi: p.doi,
    url: p.url,
    apa: apa(p),
    search: searchText(p),
  }))
}

export function publicationSegments(): Segment[] {
  return sections.publications.filterLabels.map((f) => ({
    type: f.type,
    label: f.label,
    n: publications.filter((p) => p.type === f.type).length,
  }))
}

/** A concise homepage index. The full searchable record lives at /publications. */
export function Publications() {
  const s = sections.publications
  const peerReviewed = publications.filter(p => p.type === "journal" || p.type === "conference").length
  const datasets = publications.filter(p => p.type === "dataset").length
  const manuscripts = publications.filter(p => p.type === "review" || p.type === "prep").length
  return (
    <section id="publications" className="section" aria-labelledby="publications-h">
      <div className="wrap">
        <SectionHead id="publications" title={s.title} intro="Selected research outputs, with the full searchable record on a separate page." />
        <div className="pub-summary">
          <div><strong>{peerReviewed}</strong><span>Peer-reviewed articles and proceedings</span></div>
          <div><strong>{datasets}</strong><span>Published datasets</span></div>
          <div><strong>{manuscripts}</strong><span>Under review or in preparation</span></div>
        </div>
        <a className="pub-all-link" href="/publications">Explore all publications <span aria-hidden="true">↗</span></a>
      </div>
    </section>
  )
}
