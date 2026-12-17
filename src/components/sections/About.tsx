import { sections, site } from "@/lib/content"
import Image from "next/image"

import { SectionHead } from "./SectionHead"

/** About (prototype `#about`): lead, body, and "The record, counted". */
export function About() {
  return (
    <section id="about" className="section" aria-labelledby="about-h">
      <div className="wrap">
        <SectionHead id="about" title={sections.about.title} />
        <div className="about-grid">
          <div className="about-copy">
          <div className="body">
            <p className="lead">{site.about.lead}</p>
            {site.about.paragraphs.map((p) => (
              <p key={p.slice(0, 32)}>{p}</p>
            ))}
          </div>
          </div>
          <figure className="about-portrait">
            <Image src="/images/asif-khan-portrait.jpg" alt="Portrait of Md. Asif Khan" width={1096} height={900} sizes="(max-width: 760px) 100vw, 34vw" />
          </figure>
        </div>
      </div>
    </section>
  )
}
