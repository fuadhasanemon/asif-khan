import { describe, expect, it } from "vitest"

import kindsJson from "@content/publication-kinds.json"
import livePublicationsJson from "@content/publications.json"
// Frozen copy of the content as ported from the prototype; the live content has since been edited.
import publicationsJson from "./fixtures/prototype-publications.json"
import researchJson from "./fixtures/prototype-research.json"
import {
  authorList,
  authorParts,
  authorship,
  facts,
  isManuscript,
  kindMeta,
  matchesQuery,
  prevNext,
  recordCounts,
  relatedFor,
  statusClass,
  venueLine,
  workMeta,
} from "@/lib/publication"
import { KindsSchema, PublicationsSchema, ResearchSchema, type Kinds, type Publication } from "@/lib/schemas"

import { protoData, protoDetail, protoPub } from "./prototype"

const pubs = PublicationsSchema.parse(publicationsJson)
const kinds = KindsSchema.parse(kindsJson) as Kinds
const research = ResearchSchema.parse(researchJson)
const byId = (id: string) => pubs.find((p) => p.id === id)!

describe("content parity: the ported publications match the prototype's data", () => {
  it("same ids in the same order", () => {
    expect(pubs.map((p) => p.id)).toEqual(protoData.pubs.map((p) => p.id))
  })
  for (const p of pubs) {
    it(`${p.id}: fields match`, () => {
      const pp = protoPub(p.id)
      expect(p.type).toBe(pp.t)
      expect(p.title).toBe(pp.title)
      expect(p.authors).toEqual(pp.au)
      expect(p.year ?? "").toBe(pp.year)
      // Manuscripts no longer name a venue (the prototype did).
      if (!isManuscript(p)) expect(p.venue ?? undefined).toBe(pp.venueName)
      expect(p.doi ?? undefined).toBe(pp.doi)
      expect(p.status ?? undefined).toBe(pp.status)
      expect(p.area).toBe(pp.area)
      expect(p.related).toEqual(pp.related ?? [])
      expect(p.methods).toEqual(pp.methods ?? [])
    })
  }
  it("kinds and research areas match", () => {
    for (const [type, label] of Object.entries(protoData.kinds)) if (type !== "review") expect(kinds[type as keyof Kinds]).toBe(label)
    expect(research.areas).toEqual(protoData.areas)
  })
})

describe("parity with the prototype's list and detail logic", () => {
  for (const p of pubs) {
    it(`${p.id}: venue line, author split, facts, authorship, related, pager`, () => {
      const pp = protoPub(p.id)
      const d = protoDetail(p.id)
      if (!isManuscript(p)) {
        expect(venueLine(p)).toBe(pp.venue)
        expect(facts(p)).toEqual(d.facts)
      }
      expect(authorParts(p)).toEqual({ pre: pp.pre, post: pp.post })
      expect(authorship(p)).toBe(d.role)
      expect(authorList(p).map((a) => ({ name: a.name, cls: a.isMe ? "me" : "", sep: a.sep }))).toEqual(d.authors)
      expect(
        relatedFor(p, pubs).map((r) => ({ why: r.why, title: r.pub.title, meta: r.pub.type === "review" ? "" : kindMeta(r.pub, kinds) })),
      ).toEqual(d.related.map((r) => ({ why: r.why, title: r.title, meta: r.meta === "Manuscript under review" ? "" : r.meta })))
      const { prev, next } = prevNext(p, pubs)
      expect(prev.title).toBe(d.prev.title)
      expect(next.title).toBe(d.next.title)
    })
  }
})

describe("authorship position", () => {
  it("covers sole, first, middle and last positions", () => {
    expect(authorship(byId("p14"))).toBe("Sole author")
    expect(authorship(byId("p1"))).toBe("First of six authors")
    expect(authorship(byId("p3"))).toBe("Third of six authors")
    expect(authorship(byId("p0"))).toBe("Third of three authors")
    expect(authorship(byId("p13"))).toBe("Sixth of eight authors")
  })
})

describe("search and status helpers", () => {
  it("matches title, coauthor and venue, case-insensitively", () => {
    expect(matchesQuery(byId("p1"), "PEERJ")).toBe(true)
    expect(matchesQuery(byId("p1"), "papia")).toBe(true)
    expect(matchesQuery(byId("p1"), "datasets")).toBe(true)
    expect(matchesQuery(byId("p1"), "  ")).toBe(true)
    expect(matchesQuery(byId("p1"), "korea")).toBe(false)
  })
  it("maps statuses to the prototype's classes", () => {
    expect(statusClass("Accepted")).toBe("st-accepted")
    expect(statusClass("Under review")).toBe("st-review")
    expect(statusClass("Being revised")).toBe("st-revised")
    expect(statusClass("In preparation")).toBe("st-prep")
    expect(statusClass(null)).toBe("")
  })
})

describe("manuscripts show their status and accepted presentation, never a venue", () => {
  const review = byId("p10")
  const revised: Publication = { ...review, status: "Being revised" }
  const talk = "Accepted for presentation, Example Annual Conference, May 1, 2030"
  const prep: Publication = { ...byId("p15"), presentation: talk }

  it("list line, facts and related-work line", () => {
    expect(venueLine(review)).toBe("Manuscript under review")
    expect(venueLine(revised)).toBe("Manuscript being revised")
    expect(facts(revised).map((f) => f.k)).toEqual(["Status", "Authorship"])
    expect(facts(revised)[0]!.v).toBe("Being revised")
    expect(facts(prep)).toContainEqual({ k: "Presentation", v: talk })
    expect(kindMeta(revised, kinds)).toBe("Manuscript, being revised")
  })
  it("research section line", () => {
    expect(workMeta(revised, kinds)).toBe("Being revised")
    expect(workMeta(prep, kinds)).toBe(`In preparation. ${talk}`)
  })
  it("search finds the status and the presentation", () => {
    expect(matchesQuery(revised, "being revised")).toBe(true)
    expect(matchesQuery(revised, "under review")).toBe(false)
    expect(matchesQuery(prep, "example annual")).toBe(true)
  })
  it("record counts come from the data", () => {
    const live = PublicationsSchema.parse(livePublicationsJson)
    expect(recordCounts(live)).toEqual({
      journalArticles: livePublicationsJson.filter((p) => p.type === "journal").length,
      underReview: livePublicationsJson.filter((p) => p.status === "Under review").length,
    })
    expect(recordCounts([review, revised, prep])).toEqual({ journalArticles: 0, underReview: 1 })
  })
})
