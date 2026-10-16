#!/usr/bin/env node
/**
 * APU design audit — the machine-checkable half of `docs/APU_DESIGN_LANGUAGE.md`.
 *
 * Static scan (no dependencies, no build) over the app source for the rules the
 * design language states: no raw colour literals, no ad-hoc font sizes, tokens
 * for spacing, WCAG 2.2 AA interaction rules (labels, roles, touch targets),
 * no emoji-as-icon, no gradient surfaces, virtualised long lists, reduced-motion
 * respected.
 *
 * Usage:
 *   node scripts/audit-design.mjs                  # compare against the baseline
 *   node scripts/audit-design.mjs --strict         # every gated rule must be 0
 *   node scripts/audit-design.mjs --json            # machine-readable report
 *   node scripts/audit-design.mjs --update-baseline # record the current counts
 *   node scripts/audit-design.mjs --files a.tsx     # audit only these files
 *
 * Exit codes: 0 clean (or within budget), 1 violations, 2 usage/precondition
 * failure.
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "..")
const SRC = join(ROOT, "src")
const APP = join(ROOT, "App.tsx")
const BASELINE_PATH = join(HERE, "design-baseline.json")

/** Files allowed to define literal colours / sizes: the token layer itself. */
const TOKEN_FILES = new Set([
  "src/theme/tokens.ts",
  "src/theme/colors.ts",
  "src/theme/scheme.ts",
  "src/theme/ethiopicFont.ts",
])

/** Screens legitimately own their layout; these dirs are scanned normally. */
const SKIP_DIRS = new Set(["node_modules", ".expo", "android", "ios", "assets"])

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u

/** Values accepted for spacing properties (single source: tokens.ts `space`). */
function tokenSpacingValues() {
  const source = readFileSync(join(SRC, "theme", "tokens.ts"), "utf8")
  const block = source.match(/export const space = \{([\s\S]*?)\} as const/)
  if (!block) return null
  const values = new Set()
  for (const match of block[1].matchAll(/:\s*(\d+)/g)) values.add(Number(match[1]))
  return values
}

const RULES = {
  "raw-hex": {
    tier: "gate",
    title: "raw colour literal outside the token layer",
    hint: "use a role from useTheme() (or the tokens module)",
  },
  "literal-font-size": {
    tier: "gate",
    title: "hard-coded fontSize",
    hint: "use the type scale from tokens (type.body, type.label, …)",
  },
  "off-scale-spacing": {
    tier: "advisory",
    title: "spacing value off the 4px token scale",
    hint: "use space.sm/md/lg/… from tokens",
  },
  "pressable-label": {
    tier: "gate",
    title: "Pressable without accessibilityLabel",
    hint: "add accessibilityLabel (verb + object) or accessibilityRole + label",
  },
  "pressable-role": {
    tier: "gate",
    title: "Pressable without accessibilityRole",
    hint: "add accessibilityRole=\"button\" (or link/tab/radio/checkbox)",
  },
  "pressable-state": {
    tier: "gate",
    title: "selectable Pressable without accessibilityState",
    hint: "add accessibilityState={{ selected }} / {{ checked }}",
  },
  "input-label": {
    tier: "gate",
    title: "TextInput without accessibilityLabel",
    hint: "add accessibilityLabel and keep the visible label associated",
  },
  "emoji-icon": {
    tier: "gate",
    title: "emoji used as an icon",
    hint: "use a real icon instead of an emoji glyph",
  },
  "gradient-surface": {
    tier: "advisory",
    title: "LinearGradient surface",
    hint: "the calm language uses a flat canvas + brand band; gradients are retired",
  },
  "unmapped-color": {
    tier: "gate",
    title: "colour literal with no dark-scheme role",
    hint: "add it to SURFACE_ROLES/TEXT_ROLES in tokens.ts (or use a role)",
  },
  "unvirtualised-list": {
    tier: "advisory",
    title: "ScrollView rendering a mapped list",
    hint: "use FlatList for lists that can grow",
  },
  "motion-not-reduced": {
    tier: "advisory",
    title: "Animated usage without useReducedMotion",
    hint: "honour the OS reduce-motion preference",
  },
  "hardcoded-copy": {
    tier: "advisory",
    title: "literal user-facing copy in <Text>",
    hint: "route the string through the i18n dictionary",
  },
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue
      walk(full, out)
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      out.push(full)
    }
  }
  return out
}

/** Attributes of every `<Name …>` opening tag, with 1-based line numbers. */
function openingTags(source, name) {
  const tags = []
  const needle = `<${name}`
  let index = source.indexOf(needle)
  while (index !== -1) {
    // Skip `<NameX` when looking for `<Name`.
    const next = source[index + needle.length]
    if (next && /[A-Za-z0-9_]/.test(next)) {
      index = source.indexOf(needle, index + 1)
      continue
    }
    let depth = 0
    let quote = null
    let cursor = index + needle.length
    for (; cursor < source.length; cursor += 1) {
      const char = source[cursor]
      if (quote) {
        if (char === quote) quote = null
        continue
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char
        continue
      }
      if (char === "{") depth += 1
      else if (char === "}") depth -= 1
      else if (char === ">" && depth === 0) break
    }
    const attrs = source.slice(index, cursor + 1)
    tags.push({ attrs, start: index, line: source.slice(0, index).split("\n").length })
    index = source.indexOf(needle, cursor + 1)
  }
  return tags
}

/** `name: { … }` style blocks as raw text (for layout heuristics). */
function styleBlocks(source) {
  return [...source.matchAll(/([A-Za-z0-9_]+)\s*:\s*\{([^{}]*)\}/g)].map((match) => ({
    name: match[1],
    body: match[2],
    line: source.slice(0, match.index).split("\n").length,
  }))
}

function scanFile(rel, source, spacing) {
  const findings = []
  const isTokenFile = TOKEN_FILES.has(rel)
  const lines = source.split("\n")
  const push = (rule, line, detail) => findings.push({ rule, line, detail })
  const code = (line) => (lines[line - 1] ?? "").trim()

  if (!isTokenFile) {
    lines.forEach((text, i) => {
      for (const match of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        push("raw-hex", i + 1, match[0])
      }
      const fontSize = text.match(/fontSize:\s*(\d+(?:\.\d+)?)/)
      if (fontSize) push("literal-font-size", i + 1, `fontSize: ${fontSize[1]}`)
      if (EMOJI.test(text)) push("emoji-icon", i + 1, text.replace(/\s+/g, " ").slice(0, 60))
    })
  }

  for (const { name, body, line } of styleBlocks(source)) {
    for (const match of body.matchAll(/\b(padding|paddingHorizontal|paddingVertical|paddingTop|paddingBottom|paddingLeft|paddingRight|margin|marginHorizontal|marginVertical|marginTop|marginBottom|marginLeft|marginRight|gap|rowGap|columnGap):\s*(\d+(?:\.\d+)?)/g)) {
      const value = Number(match[2])
      if (spacing && !spacing.has(value)) {
        push("off-scale-spacing", line, `${name}.${match[1]}: ${value}`)
      }
    }
  }

  for (const { attrs, line } of openingTags(source, "Pressable")) {
    if (!/accessibilityLabel\s*=/.test(attrs)) push("pressable-label", line, code(line).slice(0, 60))
    if (!/accessibilityRole\s*=/.test(attrs)) push("pressable-role", line, code(line).slice(0, 60))
    // A control whose style reacts to `active`/`selected` is a toggle or tab:
    // assistive tech must be told the state, not just the label.
    const looksSelectable = /\b(active|selected)\b/.test(attrs) || /\bactive\b/.test(attrs)
    if (looksSelectable && !/accessibilityState\s*=/.test(attrs)) {
      push("pressable-state", line, code(line).slice(0, 60))
    }
  }

  for (const { attrs, line } of openingTags(source, "TextInput")) {
    if (!/accessibilityLabel\s*=/.test(attrs)) push("input-label", line, code(line).slice(0, 60))
  }

  if (/LinearGradient/.test(source)) {
    source.split("\n").forEach((text, i) => {
      if (/LinearGradient/.test(text)) push("gradient-surface", i + 1, code(i + 1).slice(0, 60))
    })
  }

  if (/<ScrollView/.test(source) && /\.map\(/.test(source)) {
    const line = source.split("\n").findIndex((l) => l.includes("<ScrollView")) + 1
    push("unvirtualised-list", line, "ScrollView + .map()")
  }

  if (/\bAnimated\./.test(source) && !/useReducedMotion/.test(source)) {
    const line = source.split("\n").findIndex((l) => /\bAnimated\./.test(l)) + 1
    push("motion-not-reduced", line, "Animated without useReducedMotion")
  }

  // Literal copy inside <Text> that never reaches the dictionary.
  for (const { attrs, start, line } of openingTags(source, "Text")) {
    const after = source.slice(start + attrs.length)
    const text = after.split("</Text>")[0] ?? ""
    const plain = text.trim()
    if (/^[A-Z][A-Za-z]+(?: [A-Za-z,'’]+){0,4}$/.test(plain) && plain.length > 3) {
      push("hardcoded-copy", line, plain.slice(0, 50))
    }
  }

  return findings
}

/** Every colour literal the token layer publishes (roles + legacy aliases). */
function knownColorLiterals() {
  const known = new Set()
  for (const file of ["tokens.ts", "colors.ts"]) {
    const source = readFileSync(join(SRC, "theme", file), "utf8")
    for (const match of source.matchAll(/"([^"]*#[0-9a-fA-F]{6}[^"]*)"/g)) known.add(match[1].toLowerCase())
  }
  return known
}

/** Cross-file rules that need the token layer, not just a regex. */
function scanUnmappedColors(rel, source, known) {
  if (TOKEN_FILES.has(rel)) return []
  const findings = []

  source.split("\n").forEach((text, i) => {
    for (const match of text.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
      if (!known.has(match[0].toLowerCase())) {
        findings.push({ rule: "unmapped-color", line: i + 1, detail: match[0] })
      }
    }
  })
  return findings
}

function parseArgs(argv) {
  const options = { strict: false, json: false, updateBaseline: false, files: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--strict") options.strict = true
    else if (arg === "--json") options.json = true
    else if (arg === "--update-baseline") options.updateBaseline = true
    else if (arg === "--files") options.files = argv[++i]?.split(",").map((f) => f.trim()) ?? []
    else if (arg === "-h" || arg === "--help") {
      console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0].replace(/^#![^\n]*\n/, ""))
      process.exit(0)
    } else {
      console.error(`Unknown argument: ${arg}`)
      process.exit(2)
    }
  }
  return options
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  const spacing = tokenSpacingValues()
  if (!spacing) {
    console.error("Could not read the spacing scale from src/theme/tokens.ts")
    process.exit(2)
  }

  const knownColors = knownColorLiterals()
  const files = options.files.length
    ? options.files.map((f) => resolve(ROOT, f))
    : [APP, ...walk(SRC)]
  const missing = files.filter((f) => !existsSync(f))
  if (missing.length) {
    console.error(`File not found: ${missing.join(", ")}`)
    process.exit(2)
  }

  /** @type {Map<string, {rule: string, line: number, detail: string}[]>} */
  const byFile = new Map()
  const counts = Object.fromEntries(Object.keys(RULES).map((rule) => [rule, 0]))

  for (const file of files) {
    const rel = relative(ROOT, file).replace(/\\/g, "/")
    const source = readFileSync(file, "utf8")
    const found = [...scanFile(rel, source, spacing), ...scanUnmappedColors(rel, source, knownColors)]
    if (found.length) byFile.set(rel, found)
    for (const finding of found) counts[finding.rule] += 1
  }

  const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
  const baseline = existsSync(BASELINE_PATH)
    ? JSON.parse(readFileSync(BASELINE_PATH, "utf8"))
    : null

  if (options.updateBaseline) {
    writeFileSync(BASELINE_PATH, `${JSON.stringify({ counts, total }, null, 2)}\n`)
    console.log(`Baseline written: ${total} findings across ${byFile.size} files`)
    console.log(JSON.stringify(counts, null, 2))
    process.exit(0)
  }

  if (options.json) {
    console.log(JSON.stringify({ total, counts, files: Object.fromEntries(byFile) }, null, 2))
    process.exit(0)
  }

  for (const [file, findings] of [...byFile.entries()].sort()) {
    console.log(`\n${file}`)
    for (const finding of findings) {
      console.log(`  ${finding.line}:${finding.rule} — ${finding.detail}`)
    }
  }

  console.log("\n=== design audit ===")
  for (const [rule, config] of Object.entries(RULES)) {
    const value = counts[rule]
    const budget = baseline?.counts?.[rule]
    const flag = value === 0 ? "ok " : config.tier === "gate" ? "!! " : "·  "
    const delta = budget === undefined ? "" : ` (baseline ${budget})`
    console.log(`${flag}${rule.padEnd(22)} ${String(value).padStart(4)}${delta}`)
  }
  console.log(`\nTotal findings: ${total}`)

  if (options.strict) {
    const gated = Object.keys(RULES).filter((rule) => RULES[rule].tier === "gate" && counts[rule] > 0)
    if (gated.length) {
      console.error(`\nSTRICT: ${gated.length} gated rule(s) still report violations: ${gated.join(", ")}`)
      process.exit(1)
    }
    console.log("\nSTRICT: every gated rule is clean.")
    process.exit(0)
  }

  if (baseline) {
    const regressions = Object.keys(RULES).filter(
      (rule) => counts[rule] > (baseline.counts?.[rule] ?? 0),
    )
    if (regressions.length) {
      console.error(`\nBUDGET: findings increased for: ${regressions.join(", ")}`)
      process.exit(1)
    }
    console.log("\nBUDGET: no rule exceeds its baseline.")
    process.exit(0)
  }

  console.log("\nNo baseline recorded yet — run with --update-baseline after reviewing the counts.")
  process.exit(0)
}

main()
