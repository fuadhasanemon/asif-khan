import Link from "next/link"
import { navItems, site } from "@/lib/content"

import { MobileMenu } from "./MobileMenu"
import { NavLinks } from "./NavLinks"
import { ThemeToggle } from "./ThemeToggle"

/**
 * Sticky bar (prototype `.nav`). Scroll spy lives in NavLinks;
 * the reading-progress scrub is wired in the motion step.
 */
export function SiteHeader() {
  const nav = navItems.map((n) => ({ href: `/#${n.id}`, label: n.label, id: n.id }))

  return (
    <header className="nav on-ledger">
      <div className="wrap navrow">
        <Link href="/#top" className="brand">
          {site.name}
        </Link>
        <NavLinks items={nav} />
        <ThemeToggle />
        <a className="btn btn-outline-light nav-cv" href="/cv">
          View my CV
        </a>
        <MobileMenu brand={site.name} items={nav} />
      </div>
      <div className="progress" aria-hidden="true">
        <span data-progress style={{ transform: "scaleX(0)" }} />
      </div>
    </header>
  )
}
