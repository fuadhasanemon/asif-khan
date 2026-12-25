import { readdir, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { expect, test } from "@playwright/test"

test.describe("admin panel", () => {
  test("rejects a wrong password, signs in, lists content, opens an editor", async ({ page }) => {
    await page.goto("/admin")
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
    await page.getByLabel("Password").fill("not-the-password")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page.locator(".admin-error")).toHaveText("That password is not right.")

    await page.getByLabel("Password").fill("e2e-admin-password")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page.getByRole("heading", { name: "Edit the site" })).toBeVisible()
    await expect(page.getByRole("link", { name: /Publications/ })).toBeVisible()
    // The test server has no storage configured: the panel says so and Save stays off.
    await expect(page.locator(".admin-note")).toContainText("Saving is off")

    await page.getByRole("link", { name: /Sections and order/ }).click()
    await expect(page.getByRole("heading", { name: "Sections and order" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled()
  })

  test("editor pages require a session", async ({ page }) => {
    await page.goto("/admin/edit/publications")
    await expect(page).toHaveURL(/\/admin$/)
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  })

  test("statistics count a real page view and need a session", async ({ page, browser, request }) => {
    for (const path of ["/stats", "/stats/asifkhan.net/", "/admin/stats", "/admin/stats/server"]) {
      const html = await (await request.get(path)).text()
      expect(html).toContain("Sign in")
      expect(html).not.toContain("Latest visitors")
      expect(html).not.toContain("1,234")
    }
    expect((await request.get("/admin/stats/asifkhan.net")).url()).toMatch(/\/admin$/)

    // Nginx sets X-Real-IP on the server; here the test does.
    const visitor = await browser.newContext({ extraHTTPHeaders: { "X-Real-IP": "81.2.69.142" } })
    const site = await visitor.newPage()
    const counted = site.waitForResponse((r) => r.url().endsWith("/visit"))
    await site.goto("/publications")
    expect((await counted).status()).toBe(204)
    await visitor.close()

    await page.goto("/stats/asifkhan.net/")
    await expect(page).toHaveURL(/\/admin\/stats$/)
    await page.getByLabel("Password").fill("e2e-admin-password")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page.getByRole("heading", { name: "Visitor statistics" })).toBeVisible()
    await expect(page.getByRole("region", { name: "Latest visitors" })).toContainText("London, England, United Kingdom")
    await expect(page.locator(".admin-note.is-warn")).toHaveCount(0)
    await page.getByRole("link", { name: "24 hours" }).click()
    await expect(page.getByRole("heading", { name: "Unique visitors per hour" })).toBeVisible()

    // The GoAccess numbers: a summary here, the detail on their own page, and the full report.
    await expect(page.locator(".stats-more")).toContainText("1,234 requests, 321 unique visitors, 1.34 GB sent")
    await page.getByRole("link", { name: "See all traffic and bots" }).click()
    await expect(page.getByRole("heading", { name: "All traffic and bots" })).toBeVisible()
    await expect(page.locator(".stats-tiles:visible")).toContainText("known bots121")
    await expect(page.getByRole("row", { name: /bingbot/ })).toContainText("81")
    await expect(page.getByRole("row", { name: /Bangladesh/ })).toContainText("7")
    await page.getByRole("link", { name: "Open the full GoAccess report" }).click()
    await expect(page.getByRole("heading", { name: "Sample visitor report" })).toBeVisible()
    const report = await page.reload()
    expect(report?.headers()["content-security-policy"]).toContain("sandbox")
    expect(report?.headers()["cache-control"]).toContain("no-store")
    expect((await page.goto("/admin/stats/no-report.example"))?.status()).toBe(404)
    expect((await page.goto("/admin/stats/..%2Fasifkhan.net"))?.status()).toBe(404)
  })

  test("the visit counter ignores unknown pages and other websites", async ({ request }) => {
    const headers = { "X-Real-IP": "2.125.160.216", "User-Agent": "Mozilla/5.0 Chrome/143.0" }
    const recorded = async () => {
      const dir = join(tmpdir(), `asifkhan-e2e-visits-${process.env.E2E_PORT ?? 3100}`)
      const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".jsonl"))
      return (await Promise.all(files.map((f) => readFile(join(dir, f), "utf8")))).join("")
    }
    await request.post("/visit", { headers, data: { path: "/not-a-page-of-this-site" } })
    await request.post("/visit", { headers: { ...headers, "Sec-Fetch-Site": "cross-site" }, data: { path: "/" } })
    expect((await request.post("/visit", { headers, data: "{" })).status()).toBe(204)
    // This address is in Boxford in the sample database.
    expect(await recorded()).not.toContain("Boxford")
  })

  test("the public traffic page shows server totals and nothing from the statistics page", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("link", { name: "All Traffic and Visitors" }).click()
    await expect(page.getByRole("heading", { name: "All Traffic and Visitors", level: 1 })).toBeVisible()
    await expect(page.locator(".traffic .stats-tiles")).toContainText("1,234")
    await expect(page.getByRole("row", { name: /Google/ })).toContainText("300")
    await expect(page.locator("#traffic")).not.toContainText(/London|Bangladesh|DigitalOcean|example\.org|Latest visitors/)
  })

  test("is not indexed", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text()
    expect(robots).toContain("Disallow: /admin")
  })
})
