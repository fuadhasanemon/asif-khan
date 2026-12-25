import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { defineConfig, devices } from "@playwright/test"

const PORT = Number(process.env.E2E_PORT ?? 3100)

/** Smoke tests run against the production build (`pnpm build` first). */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /(mobile|motion|interactive|gallery|ask)\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }, testMatch: /mobile\.spec/ },
    // Timing-sensitive (the 1.5 s motion claim window, the hero scene): runs after the others, without CPU contention.
    {
      name: "motion",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      testMatch: /(motion|interactive)\.spec/,
      dependencies: ["desktop", "mobile"],
      fullyParallel: false,
    },
    // Changes what the whole site links to (footer, sitemap), so it runs alone at the end (on its own: --project=gallery --no-deps).
    { name: "gallery", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testMatch: /gallery\.spec/, dependencies: ["motion"] },
    // Puts a button on every page while it runs, so it is last (on its own: --project=ask --no-deps).
    { name: "ask", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testMatch: /ask\.spec/, dependencies: ["gallery"] },
  ],
  webServer: [
    { command: `node tests/e2e/fixtures/claude-stand-in.mjs ${PORT + 1}`, port: PORT + 1, reuseExistingServer: !process.env.CI },
    {
      command: `pnpm start -p ${PORT}`,
      // Throwaway admin password for the admin e2e test (no storage is configured, so nothing can be saved).
      env: {
        ADMIN_PASSWORD: "e2e-admin-password",
        STATS_DIR: "tests/e2e/fixtures/stats",
        VISITS_DIR: join(tmpdir(), `asifkhan-e2e-visits-${PORT}`),
        GALLERY_DIR: mkdtempSync(join(tmpdir(), "asifkhan-e2e-gallery-")),
        GEOIP_DIR: "tests/unit/fixtures/geoip",
        ASK_DIR: mkdtempSync(join(tmpdir(), "asifkhan-e2e-ask-")),
        // Never the real API: a stand-in answers (tests/e2e/fixtures/claude-stand-in.mjs).
        ANTHROPIC_BASE_URL: `http://127.0.0.1:${PORT + 1}`,
        ANTHROPIC_API_KEY: "e2e",
      },
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
})
