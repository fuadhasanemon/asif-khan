import { expect, test } from "@playwright/test"

import { gotoReady } from "./ready"

test.describe("home page", () => {
  test("renders public sections, one h1, no console errors", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
    await gotoReady(page, "/")
    for (const id of ["top", "about", "experience", "skills", "publications", "recognition", "contact"])
      await expect(page.locator(`#${id}`)).toBeAttached()
    await expect(page.locator("#research")).toHaveCount(0)
    await expect(page.getByRole("navigation", { name: "Sections" }).first().getByRole("link", { name: "Research" })).toHaveCount(0)
    await expect(page.locator("h1")).toHaveCount(1)
    await expect(page.locator("h1")).toHaveText("Md. Asif Khan")
    expect(errors).toEqual([])
  })

  test("latest update appears once and stays readable when motion is paused", async ({ page }) => {
    await gotoReady(page, "/")
    await expect(page.locator(".news-headline")).toHaveCount(1)
    await expect(page.locator(".news-headline")).toContainText("Bangladesh Election Commission Dataset")
    await expect(page.locator(".news-headline")).not.toContainText("Numbering the Dead")
    await expect(page.locator(".news-headline").getByRole("link", { name: "https://doi.org/10.7910/DVN/TDDBMX" })).toBeAttached()
    const left = () => page.locator(".news-track").evaluate((el) => el.getBoundingClientRect().left)
    const before = await left()
    await page.waitForTimeout(500)
    expect(await left()).toBeLessThan(before)
    await page.locator(".motion-toggle").first().click()
    await expect(page.locator("html")).toHaveAttribute("data-motion-paused", "")
    await expect(page.locator(".news-headline")).toBeVisible()
  })

  test("the hero texts are two whole lines that end together, clear of the map", async ({ page }) => {
    await gotoReady(page, "/")
    for (const text of [".hero-statement", ".hero-sub"]) {
      const ends = await page.locator(`${text} > span`).evaluateAll((lines) =>
        lines.map((line) => {
          const box = document.createRange()
          box.selectNodeContents(line)
          return box.getBoundingClientRect().right
        })
      )
      expect(ends).toHaveLength(2)
      expect(Math.abs(ends[0]! - ends[1]!)).toBeLessThan(2)
      expect(ends[0]!).toBeLessThan((await page.locator("#hero-field").boundingBox())!.x + 100)
    }
  })

  test("publications restores search and citation tools without counts", async ({ page }) => {
    await gotoReady(page, "/")
    const section = page.locator("#publications")
    await expect(section.locator(".pub-title").first()).toContainText("An appraisal of the economic imperatives")
    await expect(page.locator('#publications a[href="https://doi.org/10.56888/biiss-journal.v47i3.a1006"]')).toBeVisible()
    await expect(section.getByRole("button", { name: "Copy citation" }).first()).toBeAttached()
    await expect(section.locator(".pub-count, .seg-n")).toHaveCount(0)
    await section.getByRole("searchbox", { name: "Search" }).fill("Sentiment analysis datasets")
    await expect(section.locator(".pub")).toHaveCount(1)
    await expect(section.locator(".pub")).toContainText("PeerJ Computer Science")
  })

  test("experience: chart bar selects a role; timeline row toggles it; hover is shared", async ({ page }) => {
    await gotoReady(page, "/")
    const bar = page.getByRole("button", { name: /^Research Intern, Autismazing/ })
    await bar.click()
    await expect(bar).toHaveAttribute("aria-pressed", "true")
    const row = page.locator(".tl-btn", { hasText: "Autismazing" })
    await expect(row).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator("#role-aut")).toBeVisible()
    await expect(page.locator("#role-ta")).toBeHidden()
    await row.click()
    await expect(row).toHaveAttribute("aria-expanded", "false")
    await page.locator(".tl-btn", { hasText: "General Secretary" }).hover()
    await expect(page.locator(".chart-row", { hasText: "BSA General Secretary" })).toHaveClass(/is-hot/)
  })

  test("experience focuses on 2025–2027 and keeps earlier roles in the chart only", async ({ page }) => {
    await gotoReady(page, "/")
    const experience = page.locator("#experience")
    await expect(experience.locator(".chart-axis .tick")).toHaveText(["2025", "2026", "2027"])
    await expect(experience.locator(".chart-context")).toHaveCount(2)
    await expect(experience.locator(".tl-btn")).toHaveCount(6)
    await expect(experience.locator(".tl")).not.toContainText("Startup advisory work")
    await expect(experience.locator(".tl")).not.toContainText("Student leadership")
  })

  test("methods remain visible from the current CV", async ({ page }) => {
    await gotoReady(page, "/")
    await expect(page.locator("#skills .methods-card")).toHaveCount(3)
    await expect(page.locator("#skills")).toContainText("Comparative case study")
    await expect(page.locator("#skills")).toContainText("Process tracing")
    await expect(page.locator("main")).not.toContainText("[Add")
  })

  test("back to top appears after the hero and returns focus to main", async ({ page }) => {
    await gotoReady(page, "/")
    await expect(page.getByRole("link", { name: "Back to top" }).last()).toBeAttached()
    await page.evaluate(() => window.scrollTo(0, 2000))
    const btn = page.locator(".totop")
    await expect(btn).toBeVisible()
    await btn.click()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(10)
    await expect(page.locator("#main")).toBeFocused()
  })

  test("scroll spy marks the current section; Recognition maps to Publications", async ({ page }) => {
    await gotoReady(page, "/")
    const nav = page.getByRole("navigation", { name: "Sections" }).first()
    await page.locator("#experience").evaluate((el) => el.scrollIntoView())
    await expect(nav.getByRole("link", { name: "Experience" })).toHaveAttribute("aria-current", "true")
    await page.locator("#recognition").evaluate((el) => el.scrollIntoView())
    await expect(nav.getByRole("link", { name: "Publications" })).toHaveAttribute("aria-current", "true")
  })
})
