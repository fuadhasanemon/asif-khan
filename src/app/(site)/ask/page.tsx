import type { Metadata } from "next"
import { Geist } from "next/font/google"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"

import { AskDesk } from "@/components/ask/AskDesk"
import { validPreviewKey } from "@/lib/admin/preview-key"
import { ASK_PATH, ASK_TITLE, greetingParts } from "@/lib/ask/model"
import { askIsPublic, readSettings } from "@/lib/ask/settings"
import { site } from "@/lib/content"

/** A chat is long reading, so this page alone uses a proportional face. */
const geist = Geist({ subsets: ["latin"], display: "swap", variable: "--font-geist" })

export const metadata: Metadata = {
  title: ASK_TITLE,
  description: "Ask about Asif's work, request a meeting, or propose a collaboration.",
  alternates: { canonical: ASK_PATH },
}

export default function AskPage({ searchParams }: PageProps<"/ask">) {
  return (
    <section className={`ask ${geist.variable}`} aria-labelledby="ask-h">
      <Suspense>
        <Desk searchParams={searchParams} />
      </Suspense>
    </section>
  )
}

/** While hidden, src/proxy.ts already answers 404; this check covers every other way in. */
async function Desk({ searchParams }: Pick<PageProps<"/ask">, "searchParams">) {
  await connection()
  const { preview, from } = await searchParams
  const key = typeof preview === "string" && validPreviewKey("ask", preview) ? preview : null
  const isPublic = await askIsPublic()
  if (!key && !isPublic) notFound()

  const { name, greeting } = await readSettings()
  return (
    <>
      {key ? (
        <p className="ask-preview">Preview. {isPublic ? "Everyone can see this page." : "Only you can see this page. This link works for an hour."}</p>
      ) : null}
      <AskDesk name={name} {...greetingParts(greeting, name)} email={site.contact.email} from={typeof from === "string" ? from : null} previewKey={key} />
    </>
  )
}
