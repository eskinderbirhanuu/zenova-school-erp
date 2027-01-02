import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const read = (l) => JSON.parse(fs.readFileSync(path.join(root, "src/lib/locales", `${l}.json`), "utf8"))
const LANGS = ["en", "am", "om", "ti"]

test("all four locales have identical key sets and no empty values", () => {
  const en = read("en")
  const enKeys = Object.keys(en).sort()
  for (const lang of LANGS) {
    const dict = read(lang)
    assert.deepEqual(Object.keys(dict).sort(), enKeys, `${lang} key set differs from en`)
    for (const key of enKeys) assert.ok(typeof dict[key] === "string" && dict[key].trim().length > 0, `${lang}.${key} is empty`)
  }
})

test("placeholders match across locales", () => {
  const en = read("en")
  const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",")
  for (const lang of LANGS) {
    const dict = read(lang)
    for (const key of Object.keys(en)) assert.equal(vars(dict[key]), vars(en[key]), `${lang}.${key} placeholder mismatch`)
  }
})

test("key chrome labels are translated in every language", () => {
  for (const lang of LANGS) {
    const dict = read(lang)
    for (const key of ["app.name", "nav.dashboard", "nav.schools", "login.signIn", "team.finance", "team.hardware", "dir.readOnly"]) {
      assert.ok(dict[key] && dict[key].length > 0, `${lang} misses ${key}`)
    }
  }
})
