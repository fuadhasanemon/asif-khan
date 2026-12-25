import Link from "next/link"

import { profiles, sections, site } from "@/lib/content"

import { CopyButton } from "@/components/site/CopyButton"
import { CurrentYear } from "@/components/site/CurrentYear"
import { GalleryLink } from "@/components/site/GalleryLink"
import { ThankYou } from "@/components/site/ThankYou"

/** Contact block on Ledger with the site footer (prototype `#contact`). */
export function Contact() {
  const { contact } = site
  const labels = sections.contact

  return (
    <section id="contact" className="contact on-ledger" aria-labelledby="contact-h">
      <div className="wrap">
        <h2 id="contact-h" className="sr">
          {sections.nav.find((n) => n.id === "contact")?.label ?? "Contact"}
        </h2>
        <p className="contact-statement" data-reveal="">
          {contact.statement}
        </p>
        <div className="contact-grid">
          <div>
            <h3 className="c-h">{labels.emailHeading}</h3>
            <a className="c-email" href={`mailto:${contact.email}`}>
              {contact.email}
            </a>
            <div className="c-actions">
              <CopyButton
                className="btn btn-outline-light c-copy"
                text={contact.email}
                label="Copy email"
                doneLabel="Email copied"
                failLabel="Copy blocked; select the address"
              />
            </div>
          </div>
          <div>
            <h3 className="c-h">{labels.profilesHeading}</h3>
            <ul className="c-links">
              {profiles.map((p) =>
                p.todo ? (
                  <li key={p.label}>
                    <span className="c-todo" title={p.href}>
                      {p.label} (link to add)
                    </span>
                  </li>
                ) : (
                  <li key={p.label}>
                    <a href={p.href}>{p.label}</a>
                  </li>
                ),
              )}
            </ul>
          </div>
          <div>
            <h3 className="c-h">{labels.locationHeading}</h3>
            <p className="c-p">{contact.location}</p>
            <a className="btn btn-signal c-cv" href="/cv">
              View my CV
            </a>
          </div>
        </div>
        <footer className="foot">
          <span>
            © <CurrentYear /> {site.name}
          </span>
          <span className="foot-tools">
            <ThankYou />
            <GalleryLink />
            <Link href="/traffic">All Traffic and Visitors</Link>
            <Link href="/#top">Back to top</Link>
          </span>
        </footer>
      </div>
    </section>
  )
}
