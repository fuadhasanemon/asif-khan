import { apa } from "@/lib/citations"
import { profiles, publications, sections } from "@/lib/content"
import { searchText } from "@/lib/publication"
import type { Segment } from "@/components/viz/CompositionBar"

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

/** CV entries in the original publication typography, with DOI links where available. */
export function Publications() {
  const s = sections.publications
  const seen = new Set<string>()
  const entries = publications.filter((p) => {
    const key = p.title.trim().toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const scholarlyProfiles = profiles.filter(p => !p.todo && ["Google Scholar", "ORCID", "ResearchGate"].includes(p.label))
  return (
    <section id="publications" className="section" aria-labelledby="publications-h">
      <div className="wrap">
        <SectionHead id="publications" title={s.title} />
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {entries.map((p) => (
            <li className="pub" style={{ gridTemplateColumns: "minmax(0, 1fr)" }} key={p.id}>
              <div>
                <h3 className="pub-title"><a href={p.href}>{p.title}</a></h3>
                {p.url && p.doi ? <a className="doi" href={p.url} target="_blank" rel="noopener noreferrer">doi.org/{p.doi}</a> : null}
              </div>
            </li>
          ))}
        </ul>
        <p className="pub-cv-note">For more, see {scholarlyProfiles.map((p, i) => (
          <span key={p.label}>{i > 0 ? ", " : ""}<a href={p.href} target="_blank" rel="noopener noreferrer">{p.label}</a></span>
        ))}.</p>
      </div>
    </section>
  )
}
