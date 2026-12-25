import type { CSSProperties } from "react"
import Link from "next/link"

import { apa } from "@/lib/citations"
import { publicationBySlug, site } from "@/lib/content"
import { SHOW_RESEARCH_EXPLORER } from "@/lib/visibility"
import { HeroPlayedFlag } from "@/components/motion/HeroPlayedFlag"
import { MotionToggle } from "@/components/motion/MotionToggle"
import { HeroMap } from "@/components/viz/hero-map/HeroMap"

/**
 * Hero (prototype `#top`). Server-rendered, so the name is the LCP element.
 *
 * The entrance uses the prototype's own CSS keyframes (`.mask-in` name rise,
 * `.rise` lines with delays .1/.42/.6/.6/.85 s), not GSAP: it starts at first
 * paint without waiting for JavaScript, so LCP never depends on the JS bundle,
 * and it still ends fully visible with JS off. Reduced motion disables it via
 * the prototype's media query. The map draws when the page is idle.
 */
export function Hero() {
  const [first, ...rest] = splitName("Asif Khan")
  const news = latestNews()

  return (
    <section id="top" className="hero on-ledger" aria-labelledby="hero-name">
      <HeroPlayedFlag />
      <div className="wrap hero-inner">
        <p className="hero-kicker rise d1">
          {site.role}
        </p>
        <h1 className="hero-name" id="hero-name">
          <span className="mask">
            <span className="mask-in">
              {first}
            </span>
          </span>{" "}
          <span className="mask">
            <span className="mask-in m2">
              {rest.join(" ")}
            </span>
          </span>
        </h1>
        <HeroMap />
        <TwoLines className="hero-statement rise d3" text={site.heroStatement} />
        <TwoLines className="hero-sub rise d4" text={site.heroSub} />
        <div className="hero-actions rise d4">
          <Link className="btn btn-signal" href={SHOW_RESEARCH_EXPLORER ? "/#research" : "/#publications"}>
            {SHOW_RESEARCH_EXPLORER ? "Explore research" : "Publications"}
          </Link>
          <a className="btn btn-outline-light" href="/cv">
            View my CV
          </a>
        </div>
      </div>
      <div className="hero-strip rise d5">
        <span className="news-badge">Latest</span>
        {/* Two copies end to end, so the line leaves on the left as it comes in on the right. */}
        <div className="news-window">
          <div className="news-track" style={{ animationDuration: `${Math.round(news.length * 0.14)}s` }}>
            <p className="news-headline">{news.line}</p>
            <p className="news-headline-again" aria-hidden="true" inert>
              {news.line}
            </p>
          </div>
        </div>
        <MotionToggle className="on-dark" />
      </div>
    </section>
  )
}

/**
 * A text broken where its two lines come out most nearly equal. From tablets up
 * the lines are kept whole, sized by the longer one, and the shorter is tracked
 * out by the few characters it lacks, so both end together without gaps between
 * words. Phones run them on as one paragraph.
 */
function TwoLines({ text, className }: { text: string; className: string }) {
  const words = text.split(" ")
  const lines = words
    .slice(1)
    .map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])
    .reduce((best, pair) => (spread(pair) < spread(best) ? pair : best), [text, ""])
  const longest = Math.max(...lines.map((l) => l.length))
  return (
    <p className={className} style={{ "--chars": longest } as CSSProperties}>
      {lines.map((line, i) => {
        const lacking = (longest - line.length) / line.length
        return (
          <span key={i} style={{ "--fit": lacking < 0.05 ? lacking.toFixed(4) : 0 } as CSSProperties}>
            {line}{" "}
          </span>
        )
      })}
    </p>
  )
}

const spread = (pair: string[]) => Math.abs(pair[0]!.length - pair[1]!.length)

/** The latest work as the site cites it, with its DOI. News that is not a publication runs as written. */
function latestNews() {
  const { text, href } = site.announcement2
  const work = publicationBySlug.get(href.split("/").pop() ?? "")
  if (!work?.url) return { length: text.length, line: <Link href={href}>{text}</Link> }
  const full = apa(work)
  return {
    length: full.length,
    line: (
      <>
        <Link href={href}>{full.replace(work.url, "").trim()}</Link> <a href={work.url}>{work.url}</a>
      </>
    ),
  }
}

/** "Md. Asif Khan" → ["Md. Asif", "Khan"]: the prototype masks the surname as its own line. */
function splitName(name: string): string[] {
  const parts = name.split(" ")
  const last = parts.pop() ?? ""
  return [parts.join(" "), last]
}
