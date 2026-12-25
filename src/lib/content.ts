/**
 * Typed content for the app. JSON is bundled through static imports, validated
 * once at module load (so a bad file fails the build), and enriched with the
 * derived fields components need. Import from Server Components and pass plain
 * data down to Client Components as props.
 */
import siteJson from "@content/site.json"
import recordJson from "@content/record.json"
import researchJson from "@content/research.json"
import experienceJson from "@content/experience.json"
import methodsJson from "@content/methods.json"
import kindsJson from "@content/publication-kinds.json"
import publicationsJson from "@content/publications.json"
import sectionsJson from "@content/sections.json"

import { bibtexKeys } from "./citations"
import {
  authorParts,
  authorship,
  doiUrl,
  kindMeta,
  recordCounts,
  statusClass,
  venueLine,
} from "./publication"
import { isTodo, validateContent, type Content, type Publication } from "./schemas"
import { SHOW_RESEARCH_EXPLORER } from "./visibility"

const result = validateContent({
  site: siteJson,
  record: recordJson,
  research: researchJson,
  experience: experienceJson,
  methods: methodsJson,
  kinds: kindsJson,
  publications: publicationsJson,
  sections: sectionsJson,
})
if (!result.ok) throw new Error(`Content validation failed:\n  - ${result.errors.join("\n  - ")}`)

export const content: Content = result.content
export const { site, research, experience, methods, kinds, sections } = content

/** record.json with its counted entries filled in from publications.json. */
const counts = recordCounts(content.publications)
export const record = content.record.map((r) => ("count" in r ? { value: counts[r.count], decimals: 0, label: r.label } : r))

/** Nav items in the configured home order (sections.homeOrder); anything not ordered (Contact) goes last. */
export const navItems = sections.nav.filter((n) => n.id !== "research" || SHOW_RESEARCH_EXPLORER).sort((a, b) => {
  const rank = (id: string) => {
    const i = (sections.homeOrder as string[]).indexOf(id)
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  return rank(a.id) - rank(b.id)
})

/** Profile links, minus TODO placeholders in production. */
export const profiles = site.contact.profiles
  .filter((p) => !isTodo(p.href) || process.env.NODE_ENV !== "production")
  .map((p) => ({ ...p, todo: isTodo(p.href) }))

/** A publication plus everything the list, detail page and palette display. */
export type PublicationView = Publication & {
  kindLabel: string
  venueLine: string
  authorsPre: string
  authorsPost: string
  authorship: string
  statusClass: string
  url: string | null
  href: string
  bibtexKey: string
}

const keys = bibtexKeys(content.publications)

export const publications: PublicationView[] = content.publications.map((p) => {
  const { pre, post } = authorParts(p)
  return {
    ...p,
    kindLabel: kinds[p.type],
    venueLine: venueLine(p),
    authorsPre: pre,
    authorsPost: post,
    authorship: authorship(p),
    statusClass: statusClass(p.status),
    url: p.doi ? doiUrl(p.doi) : null,
    href: `/publications/${p.slug}`,
    bibtexKey: keys.get(p.id)!,
  }
})

export const publicationById = new Map(publications.map((p) => [p.id, p]))
export const publicationBySlug = new Map(publications.map((p) => [p.slug, p]))

export function relatedMeta(p: Publication): string {
  return kindMeta(p, kinds)
}

export const absoluteUrl = (path: string) => new URL(path, site.domain).toString()
