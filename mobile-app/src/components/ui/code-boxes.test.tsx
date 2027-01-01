import { useState } from "react"
import { afterEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, render, type ScreenHarness } from "../../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../../i18n"
import { CodeBoxes } from "./code-boxes"

let mounted: ScreenHarness | null = null

afterEach(() => {
  mounted?.unmount()
  mounted = null
  resetMobileStore()
})

function Live() {
  const [value, setValue] = useState("")
  return <CodeBoxes label="School code" value={value} onChangeText={setValue} />
}

test("code boxes start as six cells, keep one value, and grow for a longer code", async () => {
  mounted = await render(
    <I18nProvider>
      <Live />
    </I18nProvider>,
  )

  assert.equal(boxCount(mounted), 6)
  const input = () => mounted!.findAll((node) => node.type === "TextInput")[0]
  assert.equal(input().props.accessibilityLabel, "School code")

  await act(async () => {
    input().props.onChangeText("  om ega  ")
  })
  assert.equal(input().props.value, "omega")
  assert.equal(boxCount(mounted), 6)

  await act(async () => {
    input().props.onChangeText("omega-north")
  })
  assert.equal(input().props.value, "omega-north")
  assert.equal(boxCount(mounted), 12, "a seventh character opens another cell, plus one empty cell")
})

function boxCount(screen: ScreenHarness): number {
  return screen.findAll((node) => flat(node.props.style).height === 64).length
}

function flat(style: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const visit = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(visit)
    else if (value && typeof value === "object") Object.assign(out, value as Record<string, unknown>)
  }
  visit(style)
  return out
}
