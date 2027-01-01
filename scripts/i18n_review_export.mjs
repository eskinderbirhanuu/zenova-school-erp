#!/usr/bin/env node
/**
 * Export every translated string for a native-speaker review pass.
 *
 * Usage: node scripts/i18n_review_export.mjs
 *
 * Writes docs/i18n/REVIEW_AM.csv (English -> Amharic) and REVIEW_OM.csv
 * (English -> Afaan Oromoo). Each row carries the file so a reviewer can open
 * the screen and the sentence in the same place.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative, extname } from "node:path"

const ROOTS = [
  { name: "frontend", dir: "frontend/src", exts: [".tsx", ".ts"] },
  { name: "control-center", dir: "control-center/frontend/src", exts: [".tsx", ".ts"] },
  { name: "mobile-app", dir: "mobile-app/src", exts: [".tsx", ".ts"] },
]

const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "__tests__", "test"])

function walk(dir, exts, out = []) {
  let entries = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, exts, out)
    else if (exts.includes(extname(entry.name))) out.push(full)
  }
  return out
}

function blockAfter(text, start) {
  let depth = 0
  let quote = null
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === "\\") i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch
    else if (ch === "{") depth++
    else if (ch === "}") {
      depth--
      if (depth === 0) return text.slice(start + 1, i)
    }
  }
  return ""
}

function parsePairs(body) {
  const pairs = {}
  const re = /^\s*[A-Za-z0-9_]+:\s*"((?:[^"\\]|\\.)*)"/gm
  while (true) {
    const m = re.exec(body)
    if (!m) break
    const key = /^\s*([A-Za-z0-9_]+):/.exec(m[0])[1]
    pairs[key] = m[1].replace(/\\"/g, '"')
  }
  return pairs
}

function locales(file) {
  const text = readFileSync(file, "utf8")
  const found = {}
  // Both styles in the repo: `en: { ... }` (frontend) and `const en = { ... }`
  // / `const am: typeof en = { ... }` (mobile i18n).
  const re = /(?:^|\s)(?:const\s+)?(en|am|om|ti)(?:\s*:\s*[^=\{\n]+)?\s*(?:=|:)\s*\{/g
  let m
  while ((m = re.exec(text))) {
    const brace = m.index + m[0].lastIndexOf("{")
    const body = blockAfter(text, brace)
    found[m[1]] = { ...(found[m[1]] ?? {}), ...parsePairs(body) }
  }
  return found
}

function csvCell(value) {
  const text = (value ?? "").replace(/\r?\n/g, " ")
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const rows = { am: [], om: [], ti: [] }
for (const root of ROOTS) {
  for (const file of walk(root.dir, root.exts)) {
    let found = {}
    try {
      found = locales(file)
    } catch {
      continue
    }
    if (!found.en) continue
    const rel = relative(".", file).replace(/\\/g, "/")
    for (const [key, english] of Object.entries(found.en)) {
      for (const lang of ["am", "om", "ti"]) {
        const translated = found[lang] && found[lang][key]
        if (!translated || translated === english) continue
        rows[lang].push([`${rel}#${key}`, english, translated, ""])
      }
    }
  }
}

for (const lang of ["am", "om", "ti"]) {
  const lines = ["key,english,current_translation,note"]
  for (const row of rows[lang]) lines.push(row.map(csvCell).join(","))
  writeFileSync(`docs/i18n/REVIEW_${lang.toUpperCase()}.csv`, lines.join("\n") + "\n")
  console.log(`${lang}: ${rows[lang].length} rows`)
}
