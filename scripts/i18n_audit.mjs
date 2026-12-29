#!/usr/bin/env node
/**
 * i18n audit — counts user-visible English strings that do not go through the
 * translation helper.
 *
 * Usage: node scripts/i18n_audit.mjs [--json]
 *
 * It is deliberately a scanner, not a compiler: it flags JSX text nodes and a
 * few common attributes, and ignores code, comments and markup. The number is a
 * budget: it should only go down.
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs"
import { join, relative, extname } from "node:path"

const ROOTS = [
  { name: "frontend", dir: "frontend/src", exts: [".tsx"] },
  { name: "control-center", dir: "control-center/frontend/src", exts: [".tsx"] },
  { name: "mobile-app", dir: "mobile-app/src", exts: [".tsx"] },
]

const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "__tests__", "test"])

const ATTRIBUTES = ["placeholder", "title", "aria-label", "label", "alt", "description"]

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

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + " ".repeat(m.length - p.length))
}

/**
 * Drop the translated copy itself: `en: { ... }, am: { ... }, om: { ... }`
 * dictionaries are the answer to the audit, not a finding. A block is removed
 * from its opening key to the brace that closes it, counting nested braces.
 */
function stripLocaleBlocks(text) {
  const re = /(^|\n)([ \t]*)(en|am|om|ti):[ \t]*\{/g
  let out = ""
  let last = 0
  let m
  while ((m = re.exec(text))) {
    let i = m.index + m[1].length + m[2].length + m[3].length
    let depth = 0
    let end = -1
    let quote = null
    for (; i < text.length; i++) {
      const ch = text[i]
      // Skip the contents of string literals: a placeholder like "{name}" is
      // text, not a brace that opens or closes a block.
      if (quote) {
        if (ch === "\\") i++
        else if (ch === quote) quote = null
        continue
      }
      if (ch === '"' || ch === "'" || ch === "`") quote = ch
      else if (ch === "{") depth++
      else if (ch === "}") {
        depth--
        if (depth === 0) {
          end = i + 1
          break
        }
      }
    }
    if (end === -1) break
    out += text.slice(last, m.index + m[1].length)
    last = end
    re.lastIndex = end
  }
  return out + text.slice(last)
}

const LETTERS = /[A-Za-z]{3,}/
const CODE_LIKE = /[{}()=;<>]|=>|\b(const|let|var|function|return|import|export)\b/
// TypeScript generics (React.ComponentPropsWithoutRef<typeof X>, VariantProps<...>)
// look like a JSX text node to the >text< scan; they are types, not copy.
const TYPE_LIKE =
  /PropsWithoutRef|ComponentProps|VariantProps|typeof\s|ReactNode|Promise\b|\b(void|string|number|boolean)\b|\w+\?:|Set</
// Things that are never translated: the brand, e-mail addresses, serial
// examples (SCH-0001, ZNV-XXXX, STU-001), and single ALL-CAPS tokens such as
// MATH / UUID / CSV / ESC which are values, not sentences.
const BRAND = /ZENOVA|Zenova|DESFire|MIFARE|Chapa/
const NOT_COPY = [
  /@/, // e-mail address as a placeholder example
  /^[\u00a9\s\d]+ZENOVA/i, // © 2026 ZENOVA footer
  /^[A-Z0-9][A-Z0-9_-]*$/, // single code token
  /^[A-Z]{2,5}-\d[\w-]*$/, // SCH-0001
  /^[A-Z]{2,4}-X{3,}/, // ZNV-XXXX-XXXX
  /^[A-Z]{2,4}\d{3}$/, // ZNV001
  /^[~#/.a-z!?]/, // paths and fragments like !m.is_read ?
  /^(GET|POST|PUT|PATCH|DELETE)\s+\//, // endpoint hints
  /\|\||&#10;|&nbsp;|\?\s*$/, // code fragments caught by the JSX text scan
  /^(Africa|America|Asia|Europe|Australia|Pacific)\//, // timezone identifiers
]

function findStrings(src) {
  const text = stripLocaleBlocks(stripComments(src))
  const found = []

  // JSX text: >Some words<
  const jsxText = />([^<>{}]+)</g
  let m
  while ((m = jsxText.exec(text))) {
    const value = m[1].trim()
    if (!value || value.length < 3) continue
    if (!LETTERS.test(value) || CODE_LIKE.test(value) || TYPE_LIKE.test(value)) continue
    if (/^[\d\s.,:%+\-/]+$/.test(value)) continue
    if (BRAND.test(value) || NOT_COPY.some((re) => re.test(value))) continue
    found.push(value)
  }

  // Attributes that show text to a user
  for (const attr of ATTRIBUTES) {
    const re = new RegExp(`${attr}\\s*=\\s*"([^"]+)"`, "g")
    while ((m = re.exec(text))) {
      const value = m[1]
      if (!LETTERS.test(value) || value.startsWith("http")) continue
      if (BRAND.test(value) || NOT_COPY.some((re) => re.test(value))) continue
      found.push(value)
    }
  }
  return found
}

function scan(root) {
  const files = walk(root.dir, root.exts)
  const perFile = []
  let total = 0
  for (const file of files) {
    let src = ""
    try {
      src = readFileSync(file, "utf8")
    } catch {
      continue
    }
    // A file that already uses the helper is reported but counted the same way:
    // the count is "strings not yet translated", not "files not using i18n".
    const strings = findStrings(src)
    const usesI18n = src.includes("@/lib/i18n") || src.includes("useTranslation") || src.includes("i18n")
    if (strings.length > 0) {
      perFile.push({ file: relative(".", file).replace(/\\/g, "/"), count: strings.length, usesI18n })
      total += strings.length
    }
  }
  perFile.sort((a, b) => b.count - a.count)
  return { total, files: perFile.length, scanned: files.length, perFile }
}

const report = {}
for (const root of ROOTS) report[root.name] = scan(root)

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2))
} else {
  const lines = ["# i18n AUDIT (generated by scripts/i18n_audit.mjs)", ""]
  lines.push("| app | files scanned | files with English text | untranslated strings |")
  lines.push("|-----|---------------|-------------------------|----------------------|")
  for (const [name, r] of Object.entries(report)) {
    lines.push(`| ${name} | ${r.scanned} | ${r.files} | ${r.total} |`)
  }
  lines.push("")
  for (const [name, r] of Object.entries(report)) {
    lines.push(`## ${name} — top 25 files`)
    lines.push("")
    lines.push("| file | strings | uses i18n helper |")
    lines.push("|------|---------|-------------------|")
    for (const row of r.perFile.slice(0, 25)) {
      lines.push(`| \`${row.file}\` | ${row.count} | ${row.usesI18n ? "yes" : "no"} |`)
    }
    lines.push("")
  }
  mkdirSync("docs/i18n", { recursive: true })
  writeFileSync("docs/i18n/AUDIT.md", lines.join("\n") + "\n")

  // Full worklist: every file, ordered by how much is left, so the remaining
  // translation can be handed out in parallel without re-running the scan.
  const work = ["# i18n WORKLIST (every file, most strings first)", ""]
  for (const [name, r] of Object.entries(report)) {
    work.push(`## ${name} — ${r.total} strings in ${r.files} files`)
    work.push("")
    work.push("| file | strings | uses i18n helper |")
    work.push("|------|---------|-------------------|")
    for (const row of r.perFile) {
      work.push(`| \`${row.file}\` | ${row.count} | ${row.usesI18n ? "yes" : "no"} |`)
    }
    work.push("")
  }
  writeFileSync("docs/i18n/WORKLIST.md", work.join("\n") + "\n")

  console.log(lines.slice(0, 12).join("\n"))
  console.log("\nwritten docs/i18n/AUDIT.md and docs/i18n/WORKLIST.md")
}
