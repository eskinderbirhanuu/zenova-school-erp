import { describe, it, expect } from "vitest"
import { readFileSync } from "fs"
import { resolve } from "path"

/*
 * Parity check: the web CSS tokens and the mobile TypeScript tokens must have the same names and
 * the same values. The mobile module has no node_modules in this repo, so it is read as text.
 */

const root = resolve(__dirname, "../../..")
const cssPath = resolve(__dirname, "../styles/zenova-tokens.css")
const tsPath = resolve(root, "mobile-app/src/theme/tokens.ts")

function normalise(v: string): string {
  return v.replace(/\s+/g, " ").trim()
}

/** Declarations in a CSS block: `--name: value;` → Map(name → value). */
function cssBlocks(css: string): { light: Map<string, string>; dark: Map<string, string>; glass: Map<string, string> } {
  const out = { light: new Map<string, string>(), dark: new Map<string, string>(), glass: new Map<string, string>() }
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css))) {
    const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim()
    const target =
      selector.includes(":root") ? out.light
      : selector.includes(".dark") ? out.dark
      : selector.includes("frosted") ? out.glass
      : null
    if (!target) continue
    const decl = /(--[\w-]+)\s*:\s*([^;]+);/g
    let d: RegExpExecArray | null
    while ((d = decl.exec(m[2]))) target.set(d[1].slice(2), normalise(d[2]))
  }
  return out
}

/** Object literal values in the TS module: `export const light = { "k": "v", ... } as const;` */
function tsBlocks(ts: string): { light: Map<string, string>; dark: Map<string, string>; glass: Map<string, string> } {
  const out = { light: new Map<string, string>(), dark: new Map<string, string>(), glass: new Map<string, string>() }
  const re = /export const (light|dark|glass) = \{([\s\S]*?)\} as const;/g
  let m: RegExpExecArray | null
  while ((m = re.exec(ts))) {
    const entry = /"([^"]+)":\s*(?:"([^"]*)"|'([^']*)')/g
    let e: RegExpExecArray | null
    while ((e = entry.exec(m[2]))) out[m[1] as "light" | "dark" | "glass"].set(e[1], normalise(e[2] ?? e[3]))
  }
  return out
}

describe("design tokens: web CSS and mobile TypeScript stay in step", () => {
  const css = cssBlocks(readFileSync(cssPath, "utf8"))
  const ts = tsBlocks(readFileSync(tsPath, "utf8"))

  it("parses all three blocks on both sides", () => {
    expect(css.light.size).toBeGreaterThan(40)
    expect(css.dark.size).toBeGreaterThan(15)
    expect(css.glass.size).toBe(3)
    expect(ts.light.size).toBe(css.light.size)
    expect(ts.dark.size).toBe(css.dark.size)
    expect(ts.glass.size).toBe(css.glass.size)
  })

  it("light tokens have the same names and values", () => {
    expect([...ts.light.keys()].sort()).toEqual([...css.light.keys()].sort())
    for (const [name, value] of css.light) expect(ts.light.get(name), name).toBe(value)
  })

  it("dark overrides have the same names and values", () => {
    expect([...ts.dark.keys()].sort()).toEqual([...css.dark.keys()].sort())
    for (const [name, value] of css.dark) expect(ts.dark.get(name), name).toBe(value)
  })

  it("glass overrides have the same names and values", () => {
    expect([...ts.glass.keys()].sort()).toEqual([...css.glass.keys()].sort())
    for (const [name, value] of css.glass) expect(ts.glass.get(name), name).toBe(value)
  })

  it("every dark override is also a light token", () => {
    for (const name of css.dark.keys()) expect(css.light.has(name), name).toBe(true)
  })

  it("keeps the S13 contrast-safe warning and secondary-ink values", () => {
    expect(css.light.get("warning")).toBe("#8f5b00")
    expect(css.light.get("ink-500")).toBe("#66736f")
  })
})
