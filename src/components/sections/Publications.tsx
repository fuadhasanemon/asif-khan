import { apa } from "@/lib/citations"
import { publications, sections } from "@/lib/content"
import { searchText } from "@/lib/publication"
import type { Segment } from "@/components/viz/CompositionBar"

import type { PublicationListItem } from "./PublicationList"
import { PublicationExplorer } from "./PublicationExplorerClient"
import { SectionHead } from "./SectionHead"

export function publicationListItems(): PublicationListItem[] {
  return publications.map((p) => ({
    id: p.id,
    type: p.type,
    kindLabel: p.kindLabel,
    year: p.year ?? "",
    title: p.title,
    href: p.href,
    authorsPre: p.authorsPre,
    authorsPost: p.authorsPost,
    venueLine: p.venueLine,
    presentation: p.presentation ?? null,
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

/** Restore the publication explorer on the homepage. */
export function Publications() {
  const s = sections.publications
  return (
    <section id="publications" className="section" aria-labelledby="publications-h">
      <div className="wrap">
        <SectionHead id="publications" title={s.title} intro={s.intro} />
        <PublicationExplorer
          items={publicationListItems()}
          segments={publicationSegments()}
          labels={{ searchLabel: s.searchLabel, searchPlaceholder: s.searchPlaceholder }}
          urlMode="hash"
        />
      </div>
    </section>
  )
}
