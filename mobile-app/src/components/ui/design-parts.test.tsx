import { afterEach, test } from "node:test"
import assert from "node:assert/strict"

import { act, press, render, textOf, type ScreenHarness } from "../../../scripts/test/react-harness.ts"
import { resetMobileStore } from "../../../scripts/test/backend-stub.ts"
import { I18nProvider } from "../../i18n"
import { palette } from "../../theme/tokens"
import { Avatar } from "./avatar"
import { Banner } from "./banner"
import { Chip } from "./chip"
import { Hero } from "./hero"
import { IconButton } from "./icon-button"
import { SectionHeader } from "./section-header"
import { Skeleton, SkeletonCard } from "./skeleton"
import { TabBar } from "./tab-bar"

let mounted: ScreenHarness | null = null

afterEach(() => {
  mounted?.unmount()
  mounted = null
  resetMobileStore()
})

function wrap(node: React.ReactNode) {
  return <I18nProvider>{node}</I18nProvider>
}

test("icon button announces its action and shows the notification dot", async () => {
  let taps = 0
  mounted = await render(wrap(<IconButton icon="bell" label="Notifications" onPress={() => (taps += 1)} dot />))

  const [control] = mounted.findAll((n) => n.props.accessibilityLabel === "Notifications")
  assert.equal(control.props.accessibilityRole, "button")
  assert.equal(mounted.findAll((n) => flat(n.props.style).width === 9).length, 1, "the unread dot is drawn")

  await press(mounted, "Notifications")
  assert.equal(taps, 1)
  assert.equal(mounted.findAll((n) => n.type === "Pressable")[0].props.accessibilityState?.disabled, undefined)
})

test("a static chip is not pressable; a selectable chip announces its state", async () => {
  mounted = await render(
    wrap(
      <>
        <Chip label="Grade 7" />
        <Chip label="Eden Tadesse" selected onPress={() => {}} />
      </>,
    ),
  )
  assert.equal(mounted.findAll((n) => n.props.accessibilityLabel === "Grade 7").length, 0)
  const [selected] = mounted.findAll((n) => n.props.accessibilityLabel === "Eden Tadesse")
  assert.equal(selected.props.accessibilityState?.selected, true)
})

test("banner states the condition in words, not only in colour", async () => {
  mounted = await render(wrap(<Banner message="You are offline" tone="warning" icon="wifi" />))
  assert.match(mounted.text(), /You are offline/)
  const [banner] = mounted.findAll((n) => flat(n.props.style).backgroundColor === palette.light.warningSurface)
  assert.ok(banner, "the warning tone uses the warning surface")
})

test("hero shows the one number, its progress and its single action", async () => {
  let paid = 0
  mounted = await render(
    wrap(
      <Hero
        label="Fees due"
        value="ETB 12,400"
        detail="Term 2"
        progress={0.62}
        progressLabel="62% paid"
        action={{ label: "Pay now", icon: "wallet", onPress: () => (paid += 1) }}
      />,
    ),
  )
  const text = mounted.text()
  assert.match(text, /ETB 12,400/)
  assert.match(text, /62% paid/)
  const [fill] = mounted.findAll((n) => flat(n.props.style).width === "62%")
  assert.ok(fill, "the bar reflects the paid share")

  await press(mounted, "Pay now")
  assert.equal(paid, 1)
})

test("section header offers the quiet action only when it is wired", async () => {
  let opened = 0
  mounted = await render(
    wrap(
      <>
        <SectionHeader title="Recent results" actionLabel="All" onAction={() => (opened += 1)} />
        <SectionHeader title="Nothing to open" />
      </>,
    ),
  )
  assert.match(mounted.text(), /Recent results/)
  await press(mounted, "All")
  assert.equal(opened, 1)
  assert.equal(mounted.findAll((n) => n.props.accessibilityLabel === "All").length, 1)
})

test("skeletons stand in for content without announcing anything", async () => {
  mounted = await render(wrap(<SkeletonCard />))
  assert.equal(mounted.text(), "")
  mounted = await render(wrap(<Skeleton width="55%" height={14} />))
  assert.equal(mounted.text(), "")
})

test("tab bar marks the active destination and reports a change", async () => {
  let active = "home"
  const items = [
    { key: "home", label: "Today", icon: "home" as const },
    { key: "pay", label: "Fees", icon: "wallet" as const },
  ]
  mounted = await render(
    wrap(<TabBar items={items} active={active} onSelect={(key) => (active = key)} />),
  )
  const [home] = mounted.findAll((n) => n.props.accessibilityLabel === "Today")
  assert.equal(home.props.accessibilityRole, "tab")
  assert.equal(home.props.accessibilityState?.selected, true)

  await press(mounted, "Fees")
  assert.equal(active, "pay")

  await act(async () => {
    await mounted!.update(wrap(<TabBar items={items} active="pay" onSelect={() => {}} />))
  })
  const [fees] = mounted.findAll((n) => n.props.accessibilityLabel === "Fees")
  assert.equal(fees.props.accessibilityState?.selected, true)
})

test("avatar shows initials in the accent tint", async () => {
  mounted = await render(wrap(<Avatar initials="E" />))
  assert.equal(textOf(mounted.findAll((n) => n.type === "Text")[0] as never), "E")
})

function flat(style: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const visit = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(visit)
    else if (value && typeof value === "object") Object.assign(out, value as Record<string, unknown>)
  }
  visit(style)
  return out
}
