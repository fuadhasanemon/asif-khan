import type { MetadataRoute } from "next"
import { connection } from "next/server"

import datasets from "@content/projects.json"

import { ASK_PATH } from "@/lib/ask/model"
import { askIsPublic } from "@/lib/ask/settings"
import { absoluteUrl, publications } from "@/lib/content"
import { GALLERY_PATH } from "@/lib/gallery/model"
import { galleryIsPublic } from "@/lib/gallery/store"

/** Home, the publication index, Talks & Events and the AI assistant when they are public, the dataset explorers, and every publication page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection()
  return [
    { url: absoluteUrl("/"), changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl("/publications"), changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/traffic"), changeFrequency: "weekly", priority: 0.2 },
    ...((await galleryIsPublic()) ? [{ url: absoluteUrl(GALLERY_PATH), changeFrequency: "monthly" as const, priority: 0.4 }] : []),
    ...((await askIsPublic()) ? [{ url: absoluteUrl(ASK_PATH), changeFrequency: "monthly" as const, priority: 0.5 }] : []),
    ...datasets.map((d) => ({ url: absoluteUrl(d.explorer), changeFrequency: "yearly" as const, priority: 0.8 })),
    ...publications.map((p) => ({
      url: absoluteUrl(p.href),
      changeFrequency: "yearly" as const,
      priority: p.type === "journal" || p.type === "conference" ? 0.7 : 0.5,
    })),
  ]
}
