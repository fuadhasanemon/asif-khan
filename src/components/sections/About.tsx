import { sections, site } from "@/lib/content"

import { SectionHead } from "./SectionHead"

/** About (prototype `#about`): lead, body, and "The record, counted". */
export function About() {
  return (
    <section id="about" className="section" aria-labelledby="about-h">
      <div className="wrap">
        <SectionHead id="about" title={sections.about.title} />
        <div className="about-copy">
          <div className="body">
            <p className="lead">{site.about.lead}</p>
            {site.about.paragraphs.map((p) => (
              <p key={p.slice(0, 32)}>{p}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
