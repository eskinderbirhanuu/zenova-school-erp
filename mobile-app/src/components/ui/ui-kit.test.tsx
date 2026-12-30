/**
 * Render tests for the 2026-12-29 design-system components.
 *
 * These pin the contract every screen relies on: an accessible label on every
 * control, a readable disabled state (not a dimmed accent fill), inline errors
 * announced to assistive tech, the segmented control reporting `selected`, the
 * language switch changing the app language immediately, and the bottom sheet
 * closing from its labelled backdrop.
 */
import { afterEach, test } from "node:test"
import assert from "node:assert/strict"
import { StyleSheet, Text } from "react-native"

import { act, press, render, textOf, type ScreenHarness } from "../../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../../scripts/test/backend-stub.ts"
import { I18nProvider, useI18n } from "../../i18n"
import { contrastRatio, control, palette } from "../../theme/tokens.ts"
import { Badge } from "./badge"
import { BottomSheet } from "./bottom-sheet"
import { PrimaryButton, SecondaryButton } from "./button"
import { Card } from "./card"
import { EmptyState } from "./empty-state"
import { ErrorState } from "./error-state"
import { LanguageSwitch } from "./language-switch"
import { ListRow } from "./list-row"
import { SegmentedControl } from "./segmented-control"
import { TextField } from "./text-field"

let mounted: ScreenHarness | null = null

afterEach(async () => {
  await mounted?.unmount()
  mounted = null
  resetMobileStore()
})

function flat(style: unknown): Record<string, unknown> {
  const value =
    typeof style === "function"
      ? (style as (state: { pressed: boolean }) => unknown)({ pressed: false })
      : style
  return StyleSheet.flatten(value as never) as unknown as Record<string, unknown>
}

function textStyle(harness: ScreenHarness, copy: string): Record<string, unknown> {
  const node = harness.findAll((n) => n.type === "Text" && textOf(n) === copy)[0]
  assert.ok(node, `no Text node reading "${copy}" in: ${harness.text()}`)
  return flat(node.props.style)
}

test("a disabled primary button stays readable instead of dimming the accent fill", async () => {
  const harness = await render(<PrimaryButton label="Continue" onPress={() => {}} disabled />)
  mounted = harness

  const [control] = harness.findAll((n) => n.props.accessibilityLabel === "Continue")
  assert.equal(control.props.accessibilityRole, "button")
  assert.equal(control.props.accessibilityState?.disabled, true)

  const background = flat(control.props.style).backgroundColor as string
  const foreground = textStyle(harness, "Continue").color as string
  assert.equal(background, palette.light.sunken)
  assert.equal(foreground, palette.light.textMuted)
  assert.equal(flat(control.props.style).opacity, undefined, "no whole-button opacity dimming")
  assert.ok(contrastRatio(foreground, background) >= 4.5, "disabled label must clear 4.5:1")
  assert.ok(contrastRatio(palette.dark.textMuted, palette.dark.sunken) >= 4.5, "and in dark mode")
})

test("buttons call their handler and show pressed + loading states", async () => {
  let primary = 0
  let secondary = 0
  const harness = await render(
    <>
      <PrimaryButton label="Continue" onPress={() => { primary += 1 }} />
      <SecondaryButton label="Scan QR code" onPress={() => { secondary += 1 }} />
    </>,
  )
  mounted = harness

  await press(harness, "Continue")
  await press(harness, "Scan QR code")
  assert.equal(primary, 1)
  assert.equal(secondary, 1)

  await harness.update(
    <>
      <PrimaryButton label="Continue" onPress={() => { primary += 1 }} loading />
      <SecondaryButton label="Scan QR code" onPress={() => { secondary += 1 }} />
    </>,
  )
  const [control] = harness.findAll((n) => n.props.accessibilityLabel === "Continue")
  assert.equal(control.props.accessibilityState?.disabled, true, "loading blocks repeat presses")
  assert.equal(harness.findAll((n) => n.type === "ActivityIndicator").length, 1)
})

test("text field: visible label, accessible full-height input, readable placeholder and inline error", async () => {
  const harness = await render(
    <TextField
      label="School code"
      value="nope"
      onChangeText={() => {}}
      placeholder="For example OMEGA"
      error="School not found"
    />,
  )
  mounted = harness

  const [input] = harness.findAll((n) => n.type === "TextInput")
  assert.equal(input.props.accessibilityLabel, "School code")
  assert.equal(input.props.placeholderTextColor, palette.light.placeholder)
  assert.equal(input.props.value, "nope", "input is preserved on error")

  const [alert] = harness.findAll((n) => n.props.role === "alert")
  assert.equal(textOf(alert), "School not found")
  assert.equal(flat(alert.props.style).color, palette.light.danger)

  const box = harness.findAll(
    (n) => n.type === "View" && flat(n.props.style).minHeight === control.input,
  )[0]
  assert.ok(box, `the input box is ${control.input} pt high, the height the design sets`)
})

test("segmented control marks the active option and reports changes", async () => {
  let changed = ""
  const harness = await render(
    <SegmentedControl
      groupLabel="Sign-in mode"
      value="email"
      onChange={(value) => {
        changed = value
      }}
      options={[
        { value: "email", label: "Email", accessibilityLabel: "Email" },
        { value: "employee", label: "ID", accessibilityLabel: "Employee ID" },
      ]}
    />,
  )
  mounted = harness

  const [first] = harness.findAll((n) => n.props.accessibilityLabel === "Email")
  assert.equal(first.props.accessibilityRole, "tab")
  assert.equal(first.props.accessibilityState?.selected, true)
  const [second] = harness.findAll((n) => n.props.accessibilityLabel === "Employee ID")
  assert.equal(second.props.accessibilityState?.selected, false)

  await press(harness, "Employee ID")
  assert.equal(changed, "employee")
})

function CopyProbe() {
  const { t } = useI18n()
  return <Text>{t("continue")}</Text>
}

test("language switch is one compact button; tapping opens a sheet and the choice changes the language", async () => {
  resetMobileStore()
  const harness = await render(
    <I18nProvider>
      <LanguageSwitch />
      <CopyProbe />
    </I18nProvider>,
  )
  mounted = harness

  assert.ok(harness.text().includes("Continue"))
  // Closed by default: only the active language code is on screen, no other option.
  assert.ok(harness.text().includes("EN"))
  assert.equal(harness.findAll((node) => node.props.accessibilityLabel === "አማርኛ").length, 0)

  await press(harness, "Language")
  assert.equal(harness.findAll((node) => node.props.accessibilityLabel === "አማርኛ").length, 1, "sheet lists the languages")
  await press(harness, "አማርኛ")
  assert.ok(harness.text().includes("ቀጥል"), harness.text())
  assert.equal(harness.findAll((node) => node.props.accessibilityLabel === "Afaan Oromoo").length, 0, "sheet closes after choosing")

  await press(harness, "ቋንቋ")
  await press(harness, "Afaan Oromoo")
  assert.ok(harness.text().includes("Itti fufi"), harness.text())
  await press(harness, "Afaan")
  await press(harness, "English")
  assert.ok(harness.text().includes("Continue"))
})

test("bottom sheet: closed renders nothing; open shows a labelled header, content and close", async () => {
  let closed = 0
  const harness = await render(
    <BottomSheet visible title="Advanced settings" closeLabel="Close" onClose={() => { closed += 1 }}>
      <Text>Body copy</Text>
    </BottomSheet>,
  )
  mounted = harness

  assert.ok(harness.text().includes("Advanced settings"))
  assert.ok(harness.text().includes("Body copy"))
  const [header] = harness.findAll((n) => n.props.accessibilityRole === "header")
  assert.equal(textOf(header), "Advanced settings")
  assert.equal(harness.findAll((n) => n.props.accessibilityLabel === "Close").length, 2, "backdrop + close button")

  await press(harness, "Close")
  assert.equal(closed, 1)

  await harness.update(
    <BottomSheet visible={false} title="Advanced settings" closeLabel="Close" onClose={() => {}}>
      <Text>Body copy</Text>
    </BottomSheet>,
  )
  assert.equal(harness.text(), "")
})

test("list row shows title + subtitle and opens on press", async () => {
  let pressed = 0
  const harness = await render(
    <ListRow title="Omega Academy" subtitle="omega.zenova.et" accessibilityLabel="Use this school: Omega Academy" onPress={() => { pressed += 1 }} />,
  )
  mounted = harness

  assert.ok(harness.text().includes("Omega Academy"))
  assert.ok(harness.text().includes("omega.zenova.et"))
  await press(harness, "Use this school: Omega Academy")
  assert.equal(pressed, 1)
})

test("badge, card, empty state and error state render their content with accessible actions", async () => {
  let retried = 0
  let acted = 0
  const harness = await render(
    <>
      <Card>
        <Badge label="Saved" tone="success" />
      </Card>
      <EmptyState title="No schools found" message="Try another name." actionLabel="Clear search" onAction={() => { acted += 1 }} />
      <ErrorState message="Could not load data." retryLabel="Retry" onRetry={() => { retried += 1 }} />
    </>,
  )
  mounted = harness

  assert.ok(harness.text().includes("Saved"))
  assert.ok(harness.text().includes("No schools found"))
  assert.ok(harness.text().includes("Try another name."))
  const [alert] = harness.findAll((n) => n.props.role === "alert")
  assert.equal(textOf(alert), "Could not load data.")

  await press(harness, "Retry")
  await press(harness, "Clear search")
  assert.equal(retried, 1)
  assert.equal(acted, 1)

  await act(async () => {})
})
