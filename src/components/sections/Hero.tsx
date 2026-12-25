import Link from "next/link"

import { site } from "@/lib/content"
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
  const latest = site.announcement2
  const [headline, ...detail] = latest.text.split(" — ")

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
        <p className="hero-statement rise d3">
          {site.heroStatement}
        </p>
        <p className="hero-sub rise d4">
          {site.heroSub}
        </p>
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
        {/* Wide screens carry the whole headline; phones take its two halves in turn. */}
        <p className="news-headline">
          <Link href={latest.href}>
            <span className="news-part">{headline}</span>
            {detail.length ? <span className="news-dash"> — </span> : null}
            {detail.length ? <span className="news-part">{detail.join(" — ")}</span> : null}
          </Link>
        </p>
        <MotionToggle className="on-dark" />
      </div>
    </section>
  )
}

/** "Md. Asif Khan" → ["Md. Asif", "Khan"]: the prototype masks the surname as its own line. */
function splitName(name: string): string[] {
  const parts = name.split(" ")
  const last = parts.pop() ?? ""
  return [parts.join(" "), last]
}
