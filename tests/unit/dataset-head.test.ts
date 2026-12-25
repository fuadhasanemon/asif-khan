import { describe, expect, it } from "vitest"

import datasets from "@content/projects.json"
import publications from "@content/publications.json"
import site from "@content/site.json"

import { addDatasetHead, licenseUrl } from "../../scripts/dataset-head.mjs"

const PAGE = '<html><head><title>T</title><meta name="description" content="Short &amp; plain."/></head><body></body></html>'
const input = (d: (typeof datasets)[number]) => ({
  site,
  dataset: d,
  publication: publications.find((p) => p.id === d.publication),
  files: ["X/a.csv", "X/part/b.csv"],
})

describe("dataset explorer tags", () => {
  it.each(datasets)("$id: has what Google Dataset Search requires", (d) => {
    const html = addDatasetHead(PAGE, input(d))
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])
    expect(ld["@type"]).toBe("Dataset")
    expect(ld.name).toBe(d.title)
    expect(ld.description.length).toBeGreaterThanOrEqual(50)
    expect(ld.description.length).toBeLessThanOrEqual(5000)
    expect(ld.license).toBe("https://creativecommons.org/licenses/by/4.0/")
    expect(ld.sameAs).toBe(`https://doi.org/${d.doi}`)
    expect(ld.distribution[1].contentUrl).toBe(`https://asifkhan.net${d.explorer}/data/X/part/b.csv`)
    expect(html).toContain(`<link rel="canonical" href="https://asifkhan.net${d.explorer}"/>`)
    expect(html).toContain(`content="https://asifkhan.net/cards/${d.id}.png"`)
    expect(html).toContain('property="og:description" content="Short &amp; plain."')
  })

  it("matches the publication record each dataset names", () => {
    for (const d of datasets) {
      const p = publications.find((x) => x.id === d.publication)
      expect(p?.type).toBe("dataset")
      expect(p?.doi).toBe(d.doi)
      expect(p?.title).toBe(d.title)
    }
  })

  it("fails on an unknown licence or a page without one </head>", () => {
    expect(() => licenseUrl("Unknown")).toThrow(/licence/)
    expect(() => addDatasetHead("<html></html>", input(datasets[0]!))).toThrow(/<\/head>/)
  })
})
