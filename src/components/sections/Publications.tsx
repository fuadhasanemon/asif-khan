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

/** A concise homepage index. The full searchable record lives at /publications. */
export function Publications() {
  const s = sections.publications
  const scholarlyProfiles = ["Google Scholar", "ORCID", "ResearchGate"].map(label => profiles.find(p => p.label === label)).filter(p => p && !p.todo)
  return (
    <section id="publications" className="section" aria-labelledby="publications-h">
      <div className="wrap">
        <SectionHead id="publications" title={s.title} intro="The CV carries the current record. For other publications and citations, see the external scholarly profiles below." />
        <div className="scholar-grid">
          {scholarlyProfiles.map((p, i) => p ? <a key={p.label} className="scholar-card" href={p.href} target="_blank" rel="noopener noreferrer">
            <span className="scholar-index">0{i + 1} / PROFILE</span>
            <span className="scholar-name">{p.label}</span>
            <span className="scholar-action">View profile <span aria-hidden="true">↗</span></span>
          </a> : null)}
          <div className="scholar-card scholar-datasets">
            <span className="scholar-index">04 / DATA</span>
            <span className="scholar-name">Harvard Dataverse</span>
            <div className="scholar-data-links">
              <a href="https://doi.org/10.7910/DVN/TDDBMX" target="_blank" rel="noopener noreferrer">Election Commission dataset ↗</a>
              <a href="https://doi.org/10.7910/DVN/CCUICV" target="_blank" rel="noopener noreferrer">1971 state records dataset ↗</a>
            </div>
          </div>
        </div>
        <p className="pub-cv-note">For the complete current record, <a href="/cv">view my CV</a>.</p>
      </div>
    </section>
  )
}
