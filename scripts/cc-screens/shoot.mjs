// Screenshot the SCREENING candidate Control Center (not the live server).
//
//   BASE=http://127.0.0.1:18080 ACCOUNTS=<accounts.json> OUT=<screens dir> \
//     node scripts/cc-screens/shoot.mjs
//
// Needs the playwright module of the main checkout (createRequire below) and a
// tunnel to the candidate proxy on U (ssh -L 127.0.0.1:18080:127.0.0.1:28000 u).
import { createRequire } from "node:module"
import { createHmac } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const require = createRequire("C:/Users/john/Pictures/ZENOVA/frontend/package.json")
const { chromium } = require("playwright")

const BASE = process.env.BASE || "http://127.0.0.1:18080"
const ACCOUNTS = process.env.ACCOUNTS || ""
const OUT = process.env.OUT || ""
if (!ACCOUNTS || !OUT) { console.error("ACCOUNTS and OUT are required"); process.exit(2) }
mkdirSync(OUT, { recursive: true })

const seed = JSON.parse(readFileSync(ACCOUNTS, "utf8"))
const byTeam = Object.fromEntries(seed.accounts.map(a => [a.team, a]))
const TEAMS = ["printing", "finance", "support", "operations", "sales", "developer", "director", "manager"]
const LANGS = ["en", "am", "om", "ti"]
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } }

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = ""
  for (const ch of secret.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0")
  const key = Buffer.alloc(bits.length / 8)
  for (let i = 0; i < key.length; i++) key[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2)
  const counter = Math.floor(Date.now() / 1000 / 30)
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(counter))
  const h = createHmac("sha1", key).update(buf).digest()
  const off = h[h.length - 1] & 0x0f
  const code = (h.readUInt32BE(off) & 0x7fffffff) % 1000000
  return String(code).padStart(6, "0")
}

async function freshCode(secret) {
  // Avoid landing on the last 3 seconds of a TOTP step.
  const left = 30 - (Math.floor(Date.now() / 1000) % 30)
  if (left < 4) await new Promise(r => setTimeout(r, (left + 1) * 1000))
  return totp(secret)
}

const problems = []

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, name + ".jpg"), fullPage: true, type: "jpeg", quality: 72 })
}

async function login(page, account) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector("#login-email", { timeout: 25000 })
  await page.fill("#login-email", account.email)
  await page.fill("#login-password", account.password)
  await page.fill("#login-totp", await freshCode(account.totp_secret))
  await page.click("button[type=submit]")
  await page.waitForSelector("aside", { timeout: 25000 })
  await page.waitForLoadState("networkidle").catch(() => {})
  await page.waitForTimeout(400)
}

const browser = await chromium.launch()

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const lang of LANGS) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: vpName === "mobile", hasTouch: vpName === "mobile" })
    await ctx.addInitScript(l => { try { localStorage.setItem("zenova-cc-lang", l) } catch {} }, lang)
    const page = await ctx.newPage()
    page.on("console", m => { if (m.type() === "error") problems.push(`${lang}/${vpName} console: ${m.text().slice(0, 300)}`) })
    page.on("pageerror", e => problems.push(`${lang}/${vpName} pageerror: ${String(e).slice(0, 300)}`))

    const tag = `${lang}--${vpName}`

    // 1. Login page (build stamp)
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" })
    await page.waitForSelector("#login-email", { timeout: 25000 })
    const stamp = await page.locator('[data-testid="build-stamp"]').first().innerText().catch(() => "")
    if (!stamp) problems.push(`${tag}: login build stamp not found`)
    await shot(page, `login--${tag}`)

    // 2. Owner menu (dashboard with the sidebar)
    await login(page, byTeam.owner)
    await shot(page, `owner-menu--${tag}`)

    // 3. Teams hub
    await page.goto(BASE + "/teams", { waitUntil: "domcontentloaded" })
    await page.waitForSelector("main", { timeout: 25000 })
    await page.waitForLoadState("networkidle").catch(() => {})
    await page.waitForTimeout(500)
    await shot(page, `teams-hub--${tag}`)

    // 4. Each team portal, opened by the owner
    for (const team of TEAMS) {
      await page.goto(BASE + `/team/${team}`, { waitUntil: "domcontentloaded" })
      await page.waitForSelector("main", { timeout: 25000 })
      await page.waitForLoadState("networkidle").catch(() => {})
      await page.waitForTimeout(500)
      const alert = await page.locator('[role="alert"]').first().innerText().catch(() => "")
      if (alert) problems.push(`${tag} team/${team}: alert "${alert.slice(0, 120)}"`)
      await shot(page, `team-${team}--${tag}`)
    }

    // 5. No-access page and a forbidden portal as the Finance team member
    await page.evaluate(() => localStorage.removeItem("cc_token"))
    await login(page, byTeam.finance)
    await page.goto(BASE + "/no-access", { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-testid="no-access"]', { timeout: 25000 })
    await page.waitForTimeout(300)
    await shot(page, `no-access--${tag}`)
    await page.goto(BASE + "/team/support", { waitUntil: "domcontentloaded" })
    await page.waitForSelector("main", { timeout: 25000 })
    await page.waitForTimeout(900)
    const forbidden = await page.locator('[role="alert"]').first().innerText().catch(() => "")
    if (!forbidden) problems.push(`${tag}: finance member opening /team/support saw no message`)
    await shot(page, `forbidden-portal--${tag}`)

    await ctx.close()
    console.log(`done ${tag}`)
  }
}

await browser.close()
writeFileSync(join(OUT, "_problems.txt"), problems.length ? problems.join("\n") + "\n" : "none\n")
console.log(problems.length ? `${problems.length} problem(s):\n` + problems.slice(0, 20).join("\n") : "no console errors, no empty alerts")
process.exit(problems.length ? 1 : 0)
