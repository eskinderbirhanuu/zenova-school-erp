#!/usr/bin/env node
/**
 * Screenshot evidence for docs/ui/mobile-2026-12-29.
 *
 * Usage:
 *   node docs/ui/mobile-2026-12-29/screenshot.mjs --out before|after [--url http://127.0.0.1:24123] [--scenario first|after-first|after-login]
 *
 * Playwright is resolved from the frontend workspace (already a devDependency
 * there); this script only drives the Expo web build at the URL given.
 */
import { createRequire } from "node:module"
import { mkdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const require = createRequire("C:/Users/john/Pictures/ZENOVA/frontend/package.json")
const { chromium } = require("playwright")

const args = process.argv.slice(2)
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const OUT = arg("out", "after")
const URL = arg("url", "http://127.0.0.1:24123")
const SCENARIO = arg("scenario", "first")
const DIR = resolve(HERE, OUT)
mkdirSync(DIR, { recursive: true })

const VIEWPORTS = [
  { name: "360x740", width: 360, height: 740 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
]
const SCHEMES = ["dark", "light"]
// `before` first screen has no language switch (finding #3) so only `en` exists there.
const LANGS = OUT === "before" ? ["en"] : ["en", "am", "om"]

async function main() {
  let browser
  try {
    browser = await chromium.launch({ headless: false })
  } catch {
    browser = await chromium.launch({ headless: true })
  }
  const context = await browser.newContext()
  const page = await context.newPage()
  const log = []

  for (const vp of VIEWPORTS) {
    for (const scheme of SCHEMES) {
      for (const lang of LANGS) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await page.emulateMedia({ colorScheme: scheme })
        // The first Expo web bundle can take a couple of minutes on a cold cache.
        await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 300000 })
        // wait for the app shell / first screen to render
        await page.waitForSelector("text=ZENOVA", { timeout: 300000 }).catch(() => {})
        await page.waitForTimeout(1500)

        // Only the redesigned screens have the language switch (the base first screen had none).
        if (OUT !== "before" && lang !== "en") {
          // Language switch in the top bar (short labels አማ | EN | OM)
          const label = lang === "am" ? "አማ" : lang === "om" ? "OM" : "EN"
          const btn = page.locator(`[aria-label="${label}"], [role="tab"]:has-text("${label}")`).first()
          if (await btn.count()) {
            await btn.click({ timeout: 3000 }).catch(() => {})
            await page.waitForTimeout(500)
          } else {
            log.push(`WARN: language switch not found for ${lang}`)
          }
        }

        const file = `${SCENARIO}-${vp.name}-${scheme}-${lang}.png`
        await page.screenshot({ path: join(DIR, file), fullPage: false })
        log.push(`saved ${OUT}/${file}`)
      }
    }
  }

  console.log(log.join("\n"))
  await browser.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
