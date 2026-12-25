import publications from "../../content/publications.json" with { type: "json" }
import { expect, test } from "@playwright/test"

import { gotoReady } from "./ready"

const manuscripts = publications.filter((p) => p.type === "review" || p.type === "prep")

test.describe("manuscripts show the status stored in publications.json", () => {
  test("publication list: Manuscripts filter, statuses and presentation lines", async ({ page }) => {
    await gotoReady(page, "/publications")
    await page.getByRole("button", { name: "Manuscripts" }).click()
    const reviews = manuscripts.filter((p) => p.type === "review")
    await expect(page.locator(".pub")).toHaveCount(reviews.length)
    for (const p of reviews) await expect(page.locator(".pub", { hasText: p.title }).locator(".pub-classification")).toHaveText(p.status!)
    await page.getByRole("button", { name: "In preparation" }).click()
    for (const p of manuscripts.filter((m) => m.presentation)) await expect(page.locator(".pub", { hasText: p.title })).toContainText(p.presentation!)
  })

  test("each page, its description, structured data and .bib file agree", async ({ request }) => {
    for (const p of manuscripts) {
      const html = await (await request.get(`/publications/${p.slug}`)).text()
      const status = p.status!.toLowerCase()
      expect(html, p.id).toContain(`"creativeWorkStatus":"${p.status}"`)
      expect(html.match(/<meta name="description" content="([^"]+)"/)?.[1], p.id).toBe(
        [`Manuscript ${status}`, p.presentation].filter(Boolean).map((s) => `${s}.`).join(" "),
      )
      const bib = await (await request.get(`/publications/${p.slug}/bib`)).text()
      expect(bib, p.id).toContain(`note = {Manuscript ${status}}`)
    }
  })

  test("the CV page points to Publications for current statuses", async ({ page }) => {
    await page.goto("/cv")
    await expect(page.getByText("For the current status of each paper, see Publications.")).toBeVisible()
    await expect(page.locator("main").getByRole("link", { name: "Publications" })).toHaveAttribute("href", "/publications")
  })

  test("the CV page says it may be out of date and links to the request form", async ({ page }) => {
    await page.goto("/cv")
    await expect(page.getByText("This CV may not include my most recent work.")).toBeVisible()
    await page.getByRole("link", { name: "Request updated CV" }).click()
    await expect(page).toHaveURL(/\/cv\/request$/)
    await expect(page.getByRole("heading", { level: 1, name: "Request CV download" })).toBeVisible()
  })
})
