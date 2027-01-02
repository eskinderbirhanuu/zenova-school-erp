import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const registry = fs.readFileSync(path.join(root, "src/lib/team-registry.ts"), "utf8")
const en = JSON.parse(fs.readFileSync(path.join(root, "src/lib/locales/en.json"), "utf8"))

test("team registry lists the 13 backend workspaces in order", () => {
  const keys = [...registry.matchAll(/^\s{4}key: "([a-z-]+)",/gm)].map((m) => m[1])
  assert.deepEqual(keys, [
    "printing",
    "finance",
    "support",
    "operations",
    "sales",
    "developer",
    "director",
    "manager",
    "implementation",
    "customer-success",
    "security",
    "marketing",
    "hardware",
  ])
})

test("every team has name, description, capability and KPI labels in all locales", () => {
  const keys = [...registry.matchAll(/^\s{4}key: "([a-z-]+)",/gm)].map((m) => m[1])
  for (const lang of ["en", "am", "om", "ti"]) {
    const dict = JSON.parse(fs.readFileSync(path.join(root, "src/lib/locales", `${lang}.json`), "utf8"))
    for (const key of keys) {
      assert.ok(dict[`team.${key}`], `${lang}: team.${key}`)
      assert.ok(dict[`team.desc.${key}`], `${lang}: team.desc.${key}`)
      assert.ok(dict[`cap.${key}`], `${lang}: cap.${key}`)
    }
  }
  for (const key of keys) assert.ok(en[`team.${key}`], `en team.${key}`)
})

test("owner navigation covers the management pages", () => {
  for (const href of ["/", "/schools", "/licenses", "/monitoring", "/updates", "/partners", "/team-accounts", "/settings"]) {
    assert.ok(registry.includes(`href: "${href}"`), `owner nav is missing ${href}`)
  }
})
