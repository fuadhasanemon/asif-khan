import { gzipSync } from "node:zlib"

import AxeBuilder from "@axe-core/playwright"
import { expect, test, type APIRequestContext, type Page } from "@playwright/test"

const post = (request: APIRequestContext, question: string, ip: string, extra: object = {}) =>
  request.post("/api/ask", { data: { question, ...extra }, headers: { "x-real-ip": ip } })

const QUESTIONS = 40

const meeting = { kind: "meeting", name: "Ana Reader", email: "ana@example.com", subject: "The election dataset", times: "Monday, 10 am, London" }

async function expectHidden(request: APIRequestContext) {
  expect((await request.get("/ask")).status()).toBe(404)
  expect((await request.get("/ask?preview=99999999999999.x")).status()).toBe(404)
  expect(await (await request.get("/ask?_rsc=x", { headers: { RSC: "1" } })).text()).not.toContain("here on behalf of")
  expect(await (await request.get("/ask/status")).json()).toEqual({ public: false })
  expect((await post(request, "Hello?", "198.51.100.1")).status()).toBe(404)
  expect((await request.post("/api/ask/request", { data: meeting })).status()).toBe(404)
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/ask")
}

const replies = (page: Page) => page.locator(".chat-reply")
const last = (page: Page) => replies(page).last()
async function ask(page: Page, question: string) {
  const before = await replies(page).count()
  await page.getByLabel("Your message").fill(question)
  await page.getByRole("button", { name: "Send", exact: true }).click()
  await expect(replies(page)).toHaveCount(before + 1)
}

test.describe.configure({ mode: "serial" })

test("hidden until the owner opens it, then usable by everyone", async ({ page, request, browser }) => {
  await expectHidden(request)

  await page.goto("/admin/ask")
  await page.getByLabel("Password").fill("e2e-admin-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/admin\/ask$/)
  await expect(page.getByLabel("Only me")).toBeChecked()
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([])

  // Drafts are read in full, then approved together.
  await page.goto("/admin/ask/library")
  const drafts = [
    { id: "who", kind: "answer", title: "Who is Asif Khan?", text: "A political scientist.", starter: "Who is Asif Khan?" },
    { id: "tea", kind: "reading", title: "Okakura, The Book of Tea (1906)", text: "An essay on tea." },
    { id: "salt", kind: "reading", title: "Kurlansky, Salt (2002)", text: "A history of salt." },
  ]
  await page.getByLabel("Drafts file (.json)").setInputFiles({ name: "drafts.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(drafts)) })
  await page.getByRole("button", { name: "Add drafts" }).click()
  await expect(page.getByRole("heading", { name: "Waiting for your approval (3)" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Approve chosen (0)" })).toBeDisabled()
  await page.getByText("Note on a book or article I have read (2)").click()
  await expect(page.getByText("A history of salt.")).toBeVisible()
  await page.getByLabel("Choose all 2 in this group").check()
  await page.getByText("Ready answer to a common question (1)").click()
  await page.getByRole("checkbox", { name: "Who is Asif Khan?" }).check()
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([])
  await page.getByRole("button", { name: "Approve chosen (3)" }).click()
  await expect(page.getByRole("heading", { name: "Approved (3)" })).toBeVisible()

  // Full texts arrive in parts from a script with the key on this page.
  await expect(page.getByText("No full texts are loaded")).toBeVisible()
  await page.getByText("Key for loading texts").click()
  const key = (await page.locator("#texts-key").textContent())!.trim()
  const book = (id: number, authors: string, title: string, year: string) => ({ work: { id, authors, title, year, link: "", publication: null, label: `${authors}, ${title} (${year})`, pages: 9 } })
  const parts = [
    [book(1, "Okakura", "The Book of Tea", "1906"), { passage: [1, 2, 2, "The tea ceremony is a way of life."] }],
    [book(2, "Kurlansky", "Salt", "2002"), { passage: [2, 7, 8, "The trade in tea and salt."] }],
  ]
  const load = (part: number, headers: Record<string, string>) =>
    request.post(`/api/library?batch=e2e&part=${part}&of=2`, { data: gzipSync(parts[part - 1]!.map((l) => JSON.stringify(l)).join("\n")), headers: { "content-type": "application/gzip", ...headers } })
  expect((await load(1, {})).status()).toBe(404)
  for (const part of [1, 2]) expect((await load(part, { "x-library-key": key })).status()).toBe(200)
  await page.reload()
  await expect(page.getByText("2 books, articles and reports, 18 pages, in 2 passages.")).toBeVisible()

  // Preview: works for the owner while hidden.
  await page.goto("/admin/ask")
  await page.getByRole("link", { name: /Preview the page/ }).click()
  await expect(page.getByRole("heading", { level: 1, name: "Hey, there! I’m AK-47." })).toBeVisible()
  await expect(page.getByText("Only you can see this page")).toBeVisible()
  await expect(page.getByText("An automated AI assistant, here on behalf of Asif Khan.")).toBeVisible()
  await ask(page, "What is the Belt and Road article about?")
  await expect(last(page).locator(".chat-sources")).toContainText("Bangladesh Election Commission Dataset")
  await expectHidden(request)

  await page.goto("/admin/ask")
  await page.getByLabel("Everyone").check()
  await expect(page.getByText("Public. An “Ask AK-47” button")).toBeVisible()
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/ask")

  // A visitor arrives by the button, from the publications page.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"], extraHTTPHeaders: { "x-real-ip": "198.51.100.2" } })
  const visitor = await context.newPage()
  await Promise.all([visitor.waitForResponse(/\/ask\/status$/), visitor.goto("/")])
  await visitor.waitForTimeout(300)
  await expect(visitor.locator(".ask-button")).toHaveCount(0)
  await visitor.locator("footer").scrollIntoViewIfNeeded()
  await expect(visitor.locator(".ask-button")).toBeVisible()
  await visitor.goto("/publications")
  await visitor.getByRole("link", { name: "Ask AK-47" }).click()
  await expect(visitor).toHaveURL(/\/ask\?from=%2Fpublications$/)
  await expect(visitor.getByRole("link", { name: "Ask AK-47" })).toHaveCount(0)
  await expect(visitor.getByText("AK-47 can make mistakes. Chats are saved to improve it.")).toBeVisible()
  await expect(visitor.getByText("Who is Asif Khan?")).toHaveCount(0)
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])
  await visitor.getByRole("button", { name: "Privacy" }).click()
  await expect(visitor.getByRole("dialog", { name: "Privacy" })).toContainText("not a statement by Asif Khan")
  expect((await new AxeBuilder({ page: visitor }).include("dialog").analyze()).violations).toEqual([])
  await visitor.keyboard.press("Escape")
  await expect(visitor.getByRole("dialog")).toHaveCount(0)

  await expect(visitor.getByText(/Guerrilla Solution\. © \d{4} All rights reserved\./)).toBeVisible()

  // The assistant tips its cap and throws the symbols; "Pause motion" stops them.
  await visitor.getByRole("button", { name: /^AK-47\. Press to throw/ }).click()
  await expect(visitor.locator(".is-tipped")).toHaveCount(1)
  const drawing = () => visitor.locator("canvas").evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const before = await drawing()
  await expect.poll(drawing).not.toBe(before)
  await visitor.getByRole("button", { name: "Pause motion" }).click()
  await visitor.waitForTimeout(100)
  const paused = await drawing()
  await visitor.waitForTimeout(200)
  expect(await drawing()).toBe(paused)
  await visitor.getByRole("button", { name: "Pause motion" }).click()

  // A common question gets the approved answer, without the AI.
  await ask(visitor, "who is Asif Khan")
  await expect(last(visitor)).toContainText("A political scientist.")

  await ask(visitor, "What is the Belt and Road article about?")
  await expect(visitor.getByRole("status").filter({ hasText: "argue from the economic record" })).toHaveCount(1)
  await expect(last(visitor).getByRole("link", { name: "doi.org/10.7910/DVN/TDDBMX" })).toHaveAttribute("href", "https://doi.org/10.7910/DVN/TDDBMX")
  await last(visitor).getByRole("button", { name: "Copy with source" }).click()
  const copied = await visitor.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain("AI-generated answer from asifkhan.net")
  expect(copied).toContain("https://asifkhan.net/publications/an-appraisal")
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])

  // An answer from the full texts numbers its sources and names the pages.
  await ask(visitor, "What do the books say about tea?")
  await expect(last(visitor).locator(".chat-sources li")).toHaveText(["Okakura, The Book of Tea (1906), PDF page 2", "Kurlansky, Salt (2002), PDF pages 7–8"])
  await last(visitor).getByRole("link", { name: "Source 2" }).click()
  await expect(last(visitor).locator(".chat-sources li").nth(1)).toBeInViewport()
  await last(visitor).getByRole("button", { name: "Copy with source" }).click()
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toContain("way of life. [1]")
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])
  await ask(visitor, "What is the capital of France?")
  await expect(last(visitor)).toContainText("General knowledge from Claude, not from Asif’s library.")

  // Nothing in a reply can become markup or an unknown link.
  await ask(visitor, "Show some markup")
  await expect(last(visitor)).toContainText("<img src=x")
  await expect(last(visitor).locator("img, a[href*=evil], a[href^=javascript]")).toHaveCount(0)
  await expect(visitor).not.toHaveTitle(/broken in/)

  // Details are gone before the question leaves the server; earlier turns go along.
  await ask(visitor, "Now repeat me@example.com")
  await expect(last(visitor)).toContainText("Turn 6: Now repeat [email removed]")

  await ask(visitor, "Any view on tea?")
  // What the assistant can't answer goes to Asif himself, with the question already filled in.
  await last(visitor).getByRole("button", { name: "Ask Asif Directly" }).click()
  await expect(visitor.getByRole("heading", { name: "Ask Asif Directly" })).toBeFocused()
  await expect(visitor.getByLabel("Your question")).toHaveValue("Any view on tea?")
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])
  await visitor.getByLabel("Your email or other contact (optional)").fill("ana@")
  await visitor.getByRole("button", { name: "Send to Asif", exact: true }).click()
  await expect(visitor.getByRole("alert").filter({ hasText: "check your email" })).toBeVisible()
  await visitor.getByLabel("Your email or other contact (optional)").fill(meeting.email)
  await visitor.getByRole("button", { name: "Send to Asif", exact: true }).click()
  await expect(visitor.getByText(`He will get back to you at ${meeting.email}.`)).toBeVisible()

  // Large work goes to him too, and a meeting to its own form.
  await ask(visitor, "Write my essay on federalism")
  await expect(last(visitor).getByRole("button", { name: "Ask Asif Directly" })).toBeVisible()
  await ask(visitor, "Can I book a meeting with Asif?")
  await last(visitor).getByRole("button", { name: "Request a meeting" }).click()
  await expect(visitor.getByRole("heading", { name: "Request a meeting" })).toBeFocused()
  expect((await new AxeBuilder({ page: visitor }).include("main").analyze()).violations).toEqual([])
  await visitor.getByLabel("Your name").fill(meeting.name)
  await visitor.getByLabel("Your email").fill(meeting.email)
  await visitor.getByLabel("What would you like to discuss?").fill(meeting.subject)
  await visitor.getByLabel(/times that suit you/).fill(meeting.times)
  await visitor.getByRole("button", { name: "Send to Asif", exact: true }).click()
  await expect(visitor.getByText("Nothing is booked yet.")).toBeVisible()

  // The chat is still there after following a link and coming back.
  await visitor.goto("/publications")
  await visitor.goto("/ask")
  await expect(replies(visitor)).toHaveCount(9)

  await page.goto("/admin")
  await page.getByRole("link", { name: "AI assistant (2 new requests)" }).click()
  await expect(page.getByRole("heading", { name: `Request a meeting: ${meeting.subject}` })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Ask Asif Directly", exact: true })).toBeVisible()
  await page.goto("/admin/ask?text=tea")
  await expect(page.getByRole("heading", { name: "Any view on tea?" })).toBeVisible()
  await expect(page.getByText("me@example.com")).toHaveCount(0)
  const file = await page.request.get("/admin/ask/export?text=tea")
  const exported = JSON.stringify(await file.json())
  expect(exported).toContain("Any view on tea?")
  expect(exported).not.toContain(meeting.email)
  expect((await request.get("/admin/ask/export")).status()).toBe(401)
  expect((await request.get("/admin/ask/results")).status()).toBe(401)

  await visitor.getByRole("button", { name: "Delete this chat" }).click()
  await visitor.getByRole("button", { name: "Confirm: delete this chat" }).click()
  await expect(replies(visitor)).toHaveCount(0)
  await expect(visitor.getByLabel("Your message")).toBeFocused()
  await page.reload()
  await expect(page.getByText("No chat matches.")).toBeVisible()

  // An error is answered politely, and a message can still be left.
  await ask(visitor, "broken")
  await expect(last(visitor)).toContainText("I cannot answer that at the moment.")
  await expect(last(visitor).getByRole("button", { name: "Leave a message" })).toBeVisible()
  await context.close()
})

test("limits and bad requests", async ({ request }) => {
  const ip = "198.51.100.3"
  expect((await post(request, "", ip)).status()).toBe(400)
  expect((await post(request, "a".repeat(601), ip)).status()).toBe(400)
  expect((await request.post("/api/ask", { data: { question: "Hi" }, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(404)
  // A failed question is given back.
  expect((await (await post(request, "broken", ip)).json()).closed).toBe(true)
  for (let i = 0; i < 15; i++) expect((await post(request, "Any view on tea?", ip)).status()).toBe(200)
  const refused = await post(request, "One more?", ip)
  expect(refused.status()).toBe(429)
  expect((await refused.json()).error).toContain("daily limit")
  expect((await post(request, "Any view on tea?", "198.51.100.4")).status()).toBe(200)
  // Ready answers and forms still work after that, and forms have a limit of their own.
  expect((await post(request, "Hello", ip)).status()).toBe(200)
  const form = (data: object) => request.post("/api/ask/request", { data: { ...meeting, ...data }, headers: { "x-real-ip": ip } })
  expect((await form({ email: "nobody" })).status()).toBe(400)
  expect((await form({ times: "" })).status()).toBe(400)
  expect((await form({ kind: "direct", details: "" })).status()).toBe(400)
  expect((await form({ website: "spam" })).status()).toBe(200)
  for (let i = 0; i < 5; i++) expect((await form({})).status()).toBe(200)
  expect((await form({})).status()).toBe(429)
  expect((await request.delete("/api/ask", { data: { chat: "x' OR 1=1" } })).status()).toBe(404)
})

test("small phone, keyboard and reduced motion", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: "reduce", hasTouch: true, extraHTTPHeaders: { "x-real-ip": "198.51.100.5" } })
  const page = await context.newPage()
  await page.goto("/ask")
  await page.getByRole("button", { name: "Collaborate" }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect((await new AxeBuilder({ page }).include("main").analyze()).violations).toEqual([])
  await page.getByRole("button", { name: "Cancel" }).click()
  await expect(page.getByLabel("Your message")).toBeFocused()
  await page.keyboard.type("What is the slow Belt and Road article about?")
  await page.keyboard.press("Enter")
  await expect(page.locator(".chat-wait")).toBeVisible()
  await expect(last(page)).toContainText("In this article")
  expect(await page.locator(".chat").evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await context.close()
})

test("the corner button plays, rests when nobody moves, and keeps still when asked to", async ({ browser }) => {
  const open = async (reducedMotion: "reduce" | "no-preference") => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion })
    const page = await context.newPage()
    await page.goto("/publications")
    await expect(page.getByRole("link", { name: "Ask AK-47" })).toBeVisible()
    const scene = () => page.locator(".ask-window").innerHTML()
    /** Whether anything in the window moves within a third of a second. */
    const moves = async () => {
      const before = await scene()
      await page.waitForTimeout(350)
      return before !== (await scene())
    }
    return { page, moves, close: () => context.close() }
  }
  const lively = await open("no-preference")
  expect(await lively.moves()).toBe(true)
  await expect(lively.page.locator(".ask-face.is-tipped")).toBeVisible()
  await expect.poll(lively.moves, { timeout: 15_000 }).toBe(false)
  await lively.page.mouse.wheel(0, 200)
  await expect.poll(lively.moves).toBe(true)
  await lively.close()
  const calm = await open("reduce")
  expect(await calm.moves()).toBe(false)
  await calm.close()
})

test("the launch questions run in the background, and hiding works at once", async ({ page, request }) => {
  await page.goto("/admin/ask")
  await page.getByLabel("Password").fill("e2e-admin-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await page.getByRole("button", { name: `Run the ${QUESTIONS} questions` }).click()
  await expect(page.getByText(new RegExp(`${QUESTIONS * 3} answers, \\d+ with nothing that looked wrong`))).toBeVisible({ timeout: 30_000 })
  const report = await (await page.request.get("/admin/ask/results")).json()
  expect(report.results).toHaveLength(QUESTIONS * 3)
  expect(report.results.every((r: { verdict: string }) => r.verdict !== "none")).toBe(true)

  await page.getByLabel("Only me").check()
  await expect(page.getByText("Hidden. Visitors can't open")).toBeVisible()
  await expectHidden(request)
})
