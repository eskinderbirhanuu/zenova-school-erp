import { afterEach, test } from "node:test"
import assert from "node:assert/strict"

import { press, render, type ScreenHarness } from "../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../i18n"
import SchoolLockedScreen from "./SchoolLockedScreen"

let mounted: ScreenHarness | null = null

afterEach(() => {
  mounted?.unmount()
  mounted = null
  resetMobileStore()
})

test("a locked school explains itself calmly and offers two ways forward", async () => {
  let retries = 0
  let changes = 0
  mounted = await render(
    <I18nProvider>
      <SchoolLockedScreen
        message="Services resume after the annual renewal is confirmed."
        onRetry={() => (retries += 1)}
        onChangeSchool={() => (changes += 1)}
      />
    </I18nProvider>,
  )

  const text = mounted.text()
  assert.match(text, /temporarily unavailable/i, "the screen says what happened without jargon")
  assert.match(text, /Services resume after the annual renewal is confirmed/)
  assert.match(text, /Message from the school/)

  await press(mounted, "Try again")
  await press(mounted, "Change school")
  assert.equal(retries, 1)
  assert.equal(changes, 1)
})

test("a lock with no operator message shows no empty card", async () => {
  mounted = await render(
    <I18nProvider>
      <SchoolLockedScreen message={null} onRetry={() => {}} onChangeSchool={() => {}} />
    </I18nProvider>,
  )
  assert.equal(mounted.text().includes("Message from the school"), false)
  assert.match(mounted.text(), /temporarily unavailable/i)
})

test("the lock screen never mentions licence mechanics to the user", async () => {
  mounted = await render(
    <I18nProvider>
      <SchoolLockedScreen message={null} onRetry={() => {}} onChangeSchool={() => {}} />
    </I18nProvider>,
  )
  const text = mounted.text().toLowerCase()
  for (const word of ["licence", "license", "jwt", "signature", "expire", "revoke", "suspend"]) {
    assert.equal(text.includes(word), false, `the screen must not say "${word}"`)
  }
})
