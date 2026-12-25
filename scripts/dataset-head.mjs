/**
 * Search and sharing tags for the dataset explorers (/project/...), which are
 * finished static pages: canonical address, link preview, and schema.org
 * Dataset markup for Google Dataset Search. Called by unpack-projects.mjs.
 */
const LICENSES = { "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/" }

/** @param {string} name */
export function licenseUrl(name) {
  const url = /** @type {Record<string, string>} */ (LICENSES)[name]
  if (!url) throw new Error(`Unknown dataset licence “${name}”`)
  return url
}

/** Address of the 1200×630 preview card for a dataset (src/app/cards/[file]/route.ts). */
export const cardPath = (/** @type {string} */ id) => `/cards/${id}.png`

const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")

export function datasetLd({ site, dataset, publication, files }) {
  const url = site.domain + dataset.explorer
  const orcid = site.contact.profiles.find((p) => p.label === "ORCID")?.href
  const doi = `https://doi.org/${dataset.doi}`
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": url,
    url,
    name: dataset.title,
    description: publication.abstract,
    identifier: doi,
    sameAs: doi,
    version: publication.volume,
    datePublished: dataset.datePublished,
    license: licenseUrl(dataset.license),
    isAccessibleForFree: true,
    creator: { "@type": "Person", "@id": `${site.domain}/#person`, name: site.name, ...(orcid ? { sameAs: orcid } : {}) },
    temporalCoverage: dataset.temporalCoverage,
    spatialCoverage: dataset.spatialCoverage,
    keywords: dataset.keywords,
    includedInDataCatalog: { "@type": "DataCatalog", name: publication.venue },
    distribution: files.map((file) => ({
      "@type": "DataDownload",
      name: file.split("/").pop(),
      encodingFormat: "text/csv",
      contentUrl: `${url}/data/${file}`,
    })),
  }
}

/** Returns the explorer's HTML with the tags added at the end of <head>. */
export function addDatasetHead(html, input) {
  const { site, dataset, publication } = input
  if (!publication.abstract) throw new Error(`${dataset.id}: the publication needs an abstract`)
  if (html.split("</head>").length !== 2) throw new Error(`${dataset.id}: expected one </head>`)
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
  if (!description) throw new Error(`${dataset.id}: the page has no description`)
  const url = site.domain + dataset.explorer
  const meta = (attr, key, content) => `<meta ${attr}="${key}" content="${content}"/>`
  const tags = [
    `<link rel="canonical" href="${url}"/>`,
    meta("property", "og:type", "website"),
    meta("property", "og:url", url),
    meta("property", "og:site_name", escapeAttr(site.name)),
    meta("property", "og:title", escapeAttr(dataset.title)),
    meta("property", "og:description", description), // already escaped in the page
    meta("property", "og:image", site.domain + cardPath(dataset.id)),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", escapeAttr(`Title card: ${dataset.title}`)),
    meta("name", "twitter:card", "summary_large_image"),
    `<script type="application/ld+json">${JSON.stringify(datasetLd(input)).replace(/</g, "\\u003c")}</script>`,
  ]
  return html.replace("</head>", () => `${tags.join("")}</head>`)
}
