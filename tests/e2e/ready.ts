import type { Page } from "@playwright/test"

/** Navigate and wait until the client motion layer runs, so later scroll positions hold. */
export async function gotoReady(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => {
    const html = document.documentElement
    return !html.hasAttribute("data-motion-ready") || (window as { __motionClaimed?: boolean }).__motionClaimed === true
  })
}
