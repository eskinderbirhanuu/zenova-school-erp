// ZEN-009 — every form control in the audited screens must have an accessible name.
//
// Before this change these pages rendered `<label>Email</label><Input ... />` with
// no `htmlFor`/`id` pair, so a screen reader announced "edit text, blank" and the
// visible label did nothing when clicked. 62 controls across seven screens were
// affected.
//
// These are static checks rather than rendered ones: the pages are client
// components that need react-query providers, a router and an authenticated
// session, which would make the test slower and more fragile than the rule it
// enforces. The scanning rules below are the contract:
//   1. every <label>/<Label> names a control via htmlFor;
//   2. every control has an id, an aria-label, or spreads a props object that
//      itself carries an id;
//   3. every htmlFor target exists in the same file, and ids are unique;
//   4. no two controls share an id (a real bug class when copy-pasting fields).
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { describe, expect, it } from "vitest"

const FORMS = [
  "src/app/(public)/login/page.tsx",
  "src/app/(public)/activate/main/page.tsx",
  "src/app/(public)/activate/admin/page.tsx",
  "src/app/(admin)/admin/school/page.tsx",
  "src/app/(registrar)/registrar/students/new/page.tsx",
  "src/app/(teacher)/teacher/profile/page.tsx",
  "src/app/(parent)/parent/profile/page.tsx",
  "src/app/(super-admin)/super-admin/settings/page.tsx",
  "src/app/(finance)/finance/invoices/new/page.tsx",
  "src/app/(admin)/admin/directors/new/page.tsx",
  "src/app/(admin)/admin/students/register/page.tsx",
  "src/app/(admin)/admin/setup/page.tsx",
]

// SelectTrigger is the focusable element of the shadcn Select, so it needs the id
// that the label points at. `<Select>` itself is the Radix root and renders no
// focusable element, so it is deliberately not a control here.
const CONTROL = /<(Input|SelectTrigger|Textarea|input|select|textarea)\b[^>]*>/g
const LABEL = /<(label|Label)\b[^>]*>/g
const SPREAD = /\{\.\.\.(\w+)\}/g

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), "utf8")
}

/** Every `<Input ...>`/`<select ...>` tag in the file. */
function controls(text: string): string[] {
  return text.match(CONTROL) ?? []
}

/** Names spread into a control, mapped to whether their declaration sets an id. */
function spreadsCarryingId(text: string): Set<string> {
  const carrying = new Set<string>()
  for (const match of text.matchAll(SPREAD)) {
    const name = match[1]
    const declaration = new RegExp(`const\\s+${name}\\s*(?::[^=]+)?=\\s*\\{([\\s\\S]*?)\\n\\s*\\}`, "m")
    const body = declaration.exec(text)?.[1] ?? ""
    // `id,` (shorthand) or `id:` both supply it.
    if (/\bid\s*(?::|,|\})/.test(body)) carrying.add(name)
  }
  return carrying
}

describe.each(FORMS)("%s", (path) => {
  const text = source(path)
  const tags = controls(text)
  const ids = tags
    .map((tag) => /\bid="([^"]+)"/.exec(tag)?.[1])
    .filter((value): value is string => Boolean(value))
  const targets = (text.match(LABEL) ?? [])
    .map((tag) => /\bhtmlFor="([^"]+)"/.exec(tag)?.[1])
    .filter((value): value is string => Boolean(value))

  it("every label is associated with a control", () => {
    // A label may name its control with htmlFor, or carry an id that a control
    // references through aria-labelledby (used by the toggle switches, which are
    // buttons rather than form fields).
    const labelledBy = new Set(
      Array.from(text.matchAll(/aria-labelledby="([^"]+)"/g)).map((match) => match[1]),
    )
    const unassociated = (text.match(LABEL) ?? []).filter((tag) => {
      if (/\bhtmlFor=/.test(tag)) return false
      const id = /\bid="([^"]+)"/.exec(tag)?.[1]
      return !(id && labelledBy.has(id))
    })
    expect(unassociated).toEqual([])
  })

  it("every control has an accessible name", () => {
    const carrying = spreadsCarryingId(text)
    const unnamed = tags.filter((tag) => {
      // Static (`id="x"`) or dynamic (`id={`x-${i}`}`) names both count.
      if (/\bid\s*=/.test(tag)) return false
      if (/\baria-label(ledby)?=/.test(tag)) return false
      const spread = /\{\.\.\.(\w+)\}/.exec(tag)
      return !(spread && carrying.has(spread[1]))
    })
    expect(unnamed).toEqual([])
  })

  it("every htmlFor points at a control in this file", () => {
    const missing = targets.filter((target) => !ids.includes(target))
    expect(missing).toEqual([])
  })

  it("control ids are unique", () => {
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index)
    expect([...new Set(duplicates)]).toEqual([])
  })
})
