#!/usr/bin/env node
/**
 * i18n gate for the Control Center:
 *  1. Every locale (en/am/om/ti) has exactly the same keys as en.json, none empty.
 *  2. Every literal `t("key")` used in src/ exists in en.json.
 * Exits 1 on any problem, so `npm run lint` fails before a missing label ships.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const locDir = path.join(root, "src/lib/locales")
const LANGS = ["en", "am", "om", "ti"]
const dicts = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(fs.readFileSync(path.join(locDir, `${l}.json`), "utf8"))]))
const enKeys = Object.keys(dicts.en)
const problems = []

for (const lang of LANGS) {
  const dict = dicts[lang]
  for (const key of enKeys) {
    if (!(key in dict)) problems.push(`${lang}: missing key ${key}`)
    else if (typeof dict[key] !== "string" || dict[key].trim() === "") problems.push(`${lang}: empty value for ${key}`)
  }
  for (const key of Object.keys(dict)) {
    if (!(key in dicts.en)) problems.push(`${lang}: extra key ${key}`)
  }
  // Placeholders must survive translation.
  for (const key of enKeys) {
    const vars = [...String(dicts.en[key]).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",")
    const translated = [...String(dict[key] ?? "").matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",")
    if (key in dict && vars !== translated) problems.push(`${lang}: placeholder mismatch in ${key} (expected {${vars}}, got {${translated}})`)
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir)) {
    const p = path.join(dir, entry)
    if (fs.statSync(p).isDirectory()) walk(p)
    else if (/\.(ts|tsx)$/.test(entry)) {
      const src = fs.readFileSync(p, "utf8")
      for (const m of src.matchAll(/\bt\(\s*(["'])([A-Za-z0-9._-]+)\1/g)) {
        if (!(m[2] in dicts.en)) problems.push(`${path.relative(root, p)}: unknown key "${m[2]}"`)
      }
    }
  }
}
walk(path.join(root, "src"))

if (problems.length) {
  console.error("i18n check FAILED:\n - " + problems.join("\n - "))
  process.exit(1)
}
console.log(`i18n check OK: ${enKeys.length} keys × ${LANGS.length} languages, no missing or unused literal keys`)
