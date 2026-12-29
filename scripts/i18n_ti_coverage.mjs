#!/usr/bin/env node
/**
 * Tigrinya coverage — how many files already carry a `ti` copy block next to
 * `en`, `am` and `om`.
 *
 * Usage: node scripts/i18n_ti_coverage.mjs
 * Writes docs/i18n/TIGRINYA.md.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, extname } from "node:path"

const ROOTS = [
  { name: "frontend", dir: "frontend/src", exts: [".tsx", ".ts"] },
  { name: "control-center", dir: "control-center/frontend/src", exts: [".tsx", ".ts"] },
  { name: "mobile-app", dir: "mobile-app/src", exts: [".tsx", ".ts"] },
]
const SKIP = new Set(["node_modules", ".next", "dist", "build", "__tests__", "test"])

function walk(dir, exts, out = []) {
  let entries = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, exts, out)
    else if (exts.includes(extname(entry.name))) out.push(full)
  }
  return out
}

const OM = /(^|[^A-Za-z])om\s*:\s*\{/
const TI = /(^|[^A-Za-z])ti\s*:\s*\{/

const rows = []
let done = 0
let pending = 0
for (const root of ROOTS) {
  for (const file of walk(root.dir, root.exts)) {
    const src = readFileSync(file, "utf8")
    if (!OM.test(src)) continue
    const has = TI.test(src)
    if (has) done++
    else pending++
    rows.push({ file: relative(".", file).replace(/\\/g, "/"), has, app: root.name })
  }
}

rows.sort((a, b) => Number(a.has) - Number(b.has) || a.file.localeCompare(b.file))

const lines = ["# Tigrinya (ti) coverage", "", `Files with a ti block: **${done}** of ${done + pending} (${pending} still English).`, ""]
for (const app of ROOTS.map((r) => r.name)) {
  const own = rows.filter((r) => r.app === app)
  const ownDone = own.filter((r) => r.has).length
  lines.push(`- ${app}: ${ownDone}/${own.length}`)
}
lines.push("", "| file | ti |", "|------|----|")
for (const row of rows) lines.push(`| \`${row.file}\` | ${row.has ? "yes" : "no"} |`)
lines.push("")
writeFileSync("docs/i18n/TIGRINYA.md", lines.join("\n"))
console.log(`ti blocks: ${done}/${done + pending}`)
