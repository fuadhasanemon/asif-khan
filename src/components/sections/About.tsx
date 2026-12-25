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
            {/* The drawing fades into white at its edges; by night this filter (site.css) trims that halo. */}
            <svg width="0" height="0" aria-hidden="true">
              <filter id="trim-halo" colorInterpolationFilters="sRGB">
                <feComponentTransfer>
                  <feFuncA type="linear" slope="6" intercept="-5" />
                </feComponentTransfer>
              </filter>
            </svg>
            <Image src="/images/asif-khan-pencil.png" alt="Pencil illustration of Asif Khan" width={530} height={724} sizes="(max-width: 760px) 100vw, 34vw" />
          </figure>
        </div>
      </div>
    </section>
  )
}
