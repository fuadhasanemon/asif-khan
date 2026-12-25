import AxeBuilder from "@axe-core/playwright"
import { expect, test, type APIRequestContext } from "@playwright/test"
import sharp from "sharp"

const PAGE = "/talks-and-events"
const photo = (background: string, width = 1800, height = 1200) => sharp({ create: { width, height, channels: 3, background } }).jpeg().toBuffer()

async function expectHidden(request: APIRequestContext) {
  expect((await request.get(PAGE)).status()).toBe(404)
  // Next's own data request for the page must not leak it either.
  expect(await (await request.get(`${PAGE}?_rsc=x`, { headers: { RSC: "1" } })).text()).not.toContain("Sample Conference")
  expect(await (await request.get(`${PAGE}/status`)).json()).toEqual({ public: false })
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain(PAGE)
}

test("the gallery is hidden until it has photos and is switched to everyone, and hides again at once", async ({ page, request, browser }) => {
  await expectHidden(request)

  await page.goto("/admin/gallery")
  await page.getByLabel("Password").fill("e2e-admin-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/admin\/gallery$/)
  await expect(page.getByLabel("Only me")).toBeChecked()

  // Everyone, but still empty: stays hidden.
  await page.getByLabel("Everyone").check()
  await expect(page.getByText("The gallery is empty")).toBeVisible()
  await expect(page.getByLabel("Everyone")).toBeEnabled()
  await expectHidden(request)
  await page.getByLabel("Only me").check()
  await expect(page.getByLabel("Only me")).toBeEnabled()

  const form = page.locator("form").filter({ hasText: "Add photos" })
  await form.getByLabel("Talk or event").fill("Sample Conference")
  await form.getByLabel("Date").fill("2026-04-10")
  await form.getByLabel("Photos from this event").setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: await photo("#456") },
    { name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: await photo("#654", 1200, 1800) },
  ])
  await form.getByRole("button", { name: "Upload" }).click()
  await expect(form.getByRole("status")).toHaveText("2 photos added.")
  await expect(form.getByRole("alert")).toContainText("broken.jpg: This file could not be read")
  await expect(page.locator(".gal-item")).toHaveCount(2)
  await page.locator(".gal-item").first().getByLabel("Caption (optional)").fill("Panel on migration")
  await page.locator(".gal-item").first().getByRole("button", { name: "Save" }).click()
  await expect(page.locator(".gal-item").first().getByRole("status")).toHaveText("Saved.")

  // Only me: the admin sees the photos, visitors can't open the page or a file.
  await expectHidden(request)
  await page.getByRole("link", { name: "Preview the page" }).click()
  await expect(page.locator(".ev-row img")).toHaveCount(2)
  const loaded = page.locator(".ev-row img").first()
  await expect.poll(() => loaded.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  const file = new URL((await loaded.getAttribute("src"))!, page.url()).pathname
  expect((await request.get(file)).status()).toBe(404)
  expect((await request.get(`${file}?key=99999999999999.x`)).status()).toBe(404)

  await page.getByRole("link", { name: "Back to the photos" }).click()
  await page.getByLabel("Everyone").check()
  await expect(page.getByText("Public. The page is linked")).toBeVisible()
  const shown = await request.get(file)
  expect(shown.status()).toBe(200)
  expect(shown.headers()["cache-control"]).toBe("private, no-cache")
  expect((await request.get(file, { headers: { "If-None-Match": shown.headers()["etag"]! } })).status()).toBe(304)
  expect(await (await request.get("/sitemap.xml")).text()).toContain(PAGE)

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const visitor = await phone.newPage()
  await visitor.goto("/publications")
  await visitor.locator("footer").getByRole("link", { name: "Talks & Events" }).click()
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("Talks & Events")
  await expect(visitor.getByText("Panel on migration")).toBeVisible()
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await visitor.waitForTimeout(1000)
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])
  await phone.close()

  await page.getByLabel("Only me").check()
  await expect(page.getByText("Hidden. Visitors can't open")).toBeVisible()
  await expectHidden(request)
  expect((await request.get(file, { headers: { "If-None-Match": shown.headers()["etag"]! } })).status()).toBe(404)

  for (const left of [1, 0]) {
    await page.getByRole("button", { name: "Remove" }).first().click()
    await page.getByRole("button", { name: "Confirm remove" }).click()
    await expect(page.locator(".gal-item")).toHaveCount(left)
  }
})
