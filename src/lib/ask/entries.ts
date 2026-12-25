/**
 * Library entries made from content/*.json. They are never stored, so a changed
 * status or a new publication reaches the assistant with the next deploy.
 *
 * Profile facts are chosen one by one: site.json also holds an email address and
 * a home city, which the assistant must not receive.
 */
import datasets from "@content/projects.json"

import type { Content } from "@/lib/schemas"
import type { PublicationView } from "@/lib/content"
import { isManuscript } from "@/lib/publication"

import { paragraphsOf, WRITTEN_KINDS, type LibraryEntry, type WrittenEntry } from "./model"

type Source = Pick<Content, "site" | "research" | "experience" | "methods"> & { publications: PublicationView[] }

const sentence = (parts: (string | null | undefined | false)[]) =>
  parts
    .filter((p): p is string => !!p)
    .map((p) => p.replace(/\.$/, ""))
    .join(". ") + "."
const names = (p: PublicationView) => `${p.authorsPre}Khan, M. A.${p.authorsPost}`

export function publicationEntry(p: PublicationView, url: (path: string) => string): LibraryEntry {
  const base = { id: p.id, title: p.title, work: p.title, source: url(p.href), authors: names(p), year: p.year ?? "" }
  if (isManuscript(p)) {
    return {
      ...base,
      stamp: "status",
      paragraphs: [sentence([`Unpublished paper: “${p.title}”`, `Current status: ${p.status}`, p.presentation])],
    }
  }
  const dataset = datasets.find((d) => d.publication === p.id)
  const paragraphs = [
    sentence([
      `${p.kindLabel}: “${p.title}” (${p.year})`,
      `Authors, in order: ${names(p)}`,
      `Asif's place in the author list: ${p.authorship.toLowerCase()}`,
      `Appeared in: ${p.venueLine}`,
      p.publisher && `Publisher: ${p.publisher}`,
      p.methods.length > 0 && `Methods: ${p.methods.join("; ")}`,
    ]),
  ]
  if (p.url) paragraphs.push(`DOI link: ${p.url}`)
  if (p.abstract) paragraphs.push(`Description: ${p.abstract}`)
  if (dataset) {
    paragraphs.push(
      sentence([
        dataset.description,
        `Released ${dataset.datePublished}, ${dataset.version.split(" ")[0]}, under ${dataset.license}`,
        `Interactive explorer: ${url(dataset.explorer)}`,
      ]),
    )
  }
  return { ...base, stamp: p.type === "dataset" ? "dataset" : "published", paragraphs }
}

function profileEntries({ site, research, experience, methods }: Source, url: (path: string) => string): LibraryEntry[] {
  const entry = (id: string, title: string, path: string, paragraphs: string[]): LibraryEntry => ({
    id: `profile-${id}`,
    stamp: "profile",
    title,
    work: title,
    source: url(path),
    paragraphs,
    authors: "",
    year: "",
  })
  return [
    entry("research", "Asif's research areas", "/#about", [
      `${site.name} is a ${site.role.toLowerCase()}. ${site.heroSub}`,
      `In Asif's own words: “${site.heroStatement}”`,
      `In Asif's own words: “${site.about.lead}”`,
      `Research lines: ${research.threads.map((t) => `${t.name} (${t.short.toLowerCase()})`).join("; ")}.`,
      `Other areas of work: ${Object.values(research.areas)
        .filter((a) => !("thread" in a) || !a.thread)
        .map((a) => a.name)
        .join("; ")}.`,
    ]),
    entry("education", "Asif's education, awards and skills", "/#about", [
      ...site.education.map((e) => `${e.degree}, ${e.institution}, ${e.year}. ${e.note}`),
      `Awards: ${site.awards.map((a) => `${a.title} (${a.meta})`).join("; ")}.`,
      `Certifications: ${site.certifications.map((c) => (c.meta ? `${c.title} (${c.meta})` : c.title)).join("; ")}.`,
      `Software: ${site.skills.software.join(", ")}. Languages: ${site.skills.languages}. Teaching: ${site.skills.teaching}.`,
    ]),
    entry("experience", "Asif's experience", "/#experience", [
      ...experience.map((x) => [`${x.title}, ${x.organization}, ${x.dates}.`, x.note, ...x.points].filter(Boolean).join(" ")),
      `Methods used in his projects: ${methods.methods
        .filter((m) => m.uses.length)
        .map((m) => `${m.name} (${m.uses.map((u) => u.title).join("; ")})`)
        .join(". ")}.`,
    ]),
  ]
}

export const contentEntries = (source: Source, url: (path: string) => string): LibraryEntry[] => [
  ...profileEntries(source, url),
  ...source.publications.map((p) => publicationEntry(p, url)),
]

/** Hand-written entries as the assistant receives them. Drafts never pass. */
export function approvedEntries(written: WrittenEntry[], publications: PublicationView[], url: (path: string) => string): LibraryEntry[] {
  return written
    .filter((w) => w.state === "approved")
    .map((w) => {
      const p = publications.find((x) => x.id === w.publication)
      return {
        id: `written-${w.id}`,
        stamp: WRITTEN_KINDS[w.kind].stamp,
        title: w.title,
        work: p?.title ?? w.title,
        source: p ? url(p.href) : url("/ask"),
        paragraphs: [...paragraphsOf(w.text), ...(w.links.length ? [`Links: ${w.links.join(" ")}`] : [])],
        authors: p ? names(p) : w.kind === "note" ? "Md. Asif Khan" : "",
        year: p?.year ?? (w.kind === "note" ? (w.approved ?? "").slice(0, 4) : ""),
      }
    })
}
