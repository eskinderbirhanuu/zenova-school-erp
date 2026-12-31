import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Animated, AppState, Easing, Image, Keyboard, Linking, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import type { Partner } from "../config/partners"
import { useReducedMotion } from "../theme/useReducedMotion"
import { useDataSaver } from "../hooks/useDataSaver"
import { useTheme } from "../theme/theme"
import { control, motion, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { hidePartnerStripForToday, isHttpsUrl, readPartnerStripHiddenUntil } from "../services/partners"
import { BottomSheet } from "./ui/bottom-sheet"
import { Badge } from "./ui/badge"
import { PrimaryButton, SecondaryButton } from "./ui/button"
import { Icon } from "./ui/icon"
import { TapPressable } from "./ui/pressable"

/**
 * The discreet partner strip.
 *
 * A slow, quiet logo band pinned at the bottom: the paid partners' logos (their
 * monogram + name while no logo is set) drift from right to left across a small
 * viewport, like a calm ticker. It stays labelled "Partners" at all times, never
 * covers content, stops while touched, while a sheet is open, in the background
 * and while the keyboard is up. With reduced motion there is no scrolling at
 * all: one partner is shown statically and the dots step through the list.
 * "Hide for today" stores a 24 h local preference. Tapping a logo opens a bottom
 * sheet with the partner's details; opening a partner site needs an explicit
 * https-only confirmation and never happens automatically.
 *
 * Placement contract (the screen decides): school-select, login and the home
 * dashboard for parents/teachers/staff; never on MFA, update-required, staff
 * login, portals, payment/receipt, QR scanner, or on the student portal unless
 * the Control Center flag `show_to_students` is on (see `canShowPartnerStrip`).
 */

/** One full pass of the logo band (right to left). Slow on purpose. */
export const PARTNER_ROTATE_MS = 26000
/** Kept for callers that still read the old cross-fade constant. */
export const PARTNER_FADE_MS = motion.fade

interface PartnerStripProps {
  items: Partner[]
  label?: string
  /** Screen/role gate (from `canShowPartnerStrip`). Defaults to true. */
  visible?: boolean
  /** Test seam: shorten the loop duration in unit tests. */
  rotateMs?: number
  fadeMs?: number
}

function monogramFor(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "Z"
}

function hasLogo(partner: Partner): boolean {
  return Boolean(partner.logo && isHttpsUrl(partner.logo))
}

function PartnerLogo({ partner, size = 26 }: { partner: Partner; size?: number }) {
  const theme = useTheme()
  const [failed, setFailed] = useState(false)
  if (hasLogo(partner) && !failed) {
    return (
      <Image
        source={{ uri: partner.logo as string }}
        style={{ width: size * 2, height: size }}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <View
      style={[
        styles.monogram,
        { width: size, height: size, backgroundColor: theme.accentSurface },
      ]}
    >
      <Text style={[styles.monogramText, { color: theme.accent }]}>{monogramFor(partner.name)}</Text>
    </View>
  )
}

function TileContent({ partner, size = 26 }: { partner: Partner; size?: number }) {
  const theme = useTheme()
  return (
    <>
      <PartnerLogo partner={partner} size={size} />
      {hasLogo(partner) ? null : (
        <Text style={[styles.tileName, { color: theme.text }]} numberOfLines={1}>
          {partner.name}
        </Text>
      )}
    </>
  )
}

export const PartnerStrip = memo(function PartnerStrip({
  items,
  label,
  visible = true,
  rotateMs = PARTNER_ROTATE_MS,
}: PartnerStripProps) {
  const theme = useTheme()
  const { t } = useI18n()
  const reducedMotion = useReducedMotion()
  const partners = useMemo(() => items.filter((item) => Boolean(item.name && item.name.trim())), [items])
  const count = partners.length

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hiddenUntil, setHiddenUntil] = useState<number | null>(null)
  const [prefsLoaded, setPrefsLoaded] = useState(false)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [appActive, setAppActive] = useState(true)
  const [sheetPartner, setSheetPartner] = useState<Partner | null>(null)
  const [confirmingLeave, setConfirmingLeave] = useState(false)
  const [loopWidth, setLoopWidth] = useState(0)
  const translateX = useRef(new Animated.Value(0)).current

  const safeIndex = count ? Math.min(index, count - 1) : 0
  const current = count ? partners[safeIndex] : null

  useEffect(() => {
    let cancelled = false
    readPartnerStripHiddenUntil()
      .then((until) => {
        if (!cancelled) {
          setHiddenUntil(until)
          setPrefsLoaded(true)
        }
      })
      .catch(() => {
        if (!cancelled) setPrefsLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onShow = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true))
    const onHide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false))
    return () => {
      onShow.remove()
      onHide.remove()
    }
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active")
    })
    return () => subscription.remove()
  }, [])

  const { dataSaver } = useDataSaver()

  // Data saver stops the marquee: a constantly repainting strip costs data and
  // battery, and the partners are still one tap away.
  const marqueeRunning =
    !reducedMotion && !dataSaver && !paused && appActive && !keyboardVisible && sheetPartner === null && count > 0 && loopWidth > 0

  useEffect(() => {
    if (!marqueeRunning) return
    translateX.setValue(0)
    const loop = Animated.loop(
      Animated.timing(translateX, {
        toValue: -loopWidth,
        duration: rotateMs,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => {
      loop.stop()
    }
  }, [marqueeRunning, loopWidth, rotateMs, translateX])

  const measureSet = useCallback((event: { nativeEvent?: { layout?: { width?: number } } }) => {
    const width = Math.round(event?.nativeEvent?.layout?.width ?? 0)
    if (width > 0) setLoopWidth((previous) => (previous === width ? previous : width))
  }, [])

  const hideForToday = useCallback(async () => {
    setSheetPartner(null)
    setConfirmingLeave(false)
    const until = await hidePartnerStripForToday()
    setHiddenUntil(until)
  }, [])

  const openSheet = useCallback((partner: Partner) => {
    setConfirmingLeave(false)
    setSheetPartner(partner)
  }, [])

  const closeSheet = useCallback(() => {
    setSheetPartner(null)
    setConfirmingLeave(false)
    setPaused(false)
  }, [])

  const openPartnerSite = useCallback(() => {
    const url = sheetPartner?.url
    if (!isHttpsUrl(url)) return
    void Linking.openURL(url)
    closeSheet()
  }, [closeSheet, sheetPartner])

  const hiddenByPrefs = hiddenUntil !== null && hiddenUntil > Date.now()
  const shown = visible && prefsLoaded && !hiddenByPrefs && !keyboardVisible && count > 0

  if (!shown) return null

  return (
    <View style={styles.root}>
      <View style={[styles.strip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.labelBox, { borderRightColor: theme.border }]}>
          <Text style={[styles.labelText, { color: theme.textMuted }]} numberOfLines={2}>
            {label ?? t("partnersLabel")}
          </Text>
        </View>

        {reducedMotion && current ? (
          <>
            <TapPressable
              label={`${t("partnersLabel")}: ${current.name}`}
              onPress={() => openSheet(current)}
              style={styles.main}
            >
              <View style={styles.mainInner}>
                <PartnerLogo partner={current} />
                <View style={styles.textWrap}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                    {current.name}
                  </Text>
                  {current.tagline ? (
                    <Text style={[styles.tagline, { color: theme.textMuted }]} numberOfLines={1}>
                      {current.tagline}
                    </Text>
                  ) : null}
                </View>
              </View>
            </TapPressable>
            {count > 1 ? (
              <View style={styles.dots}>
                {partners.map((partner, dotIndex) => (
                  <TapPressable
                    key={`${partner.name}-${dotIndex}`}
                    label={`${t("partnerDot")} ${dotIndex + 1}`}
                    role="tab"
                    selected={dotIndex === safeIndex}
                    onPress={() => setIndex(dotIndex)}
                    hitSlop={{ top: 12, bottom: 12, left: 14, right: 14 }}
                    style={styles.dotTarget}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: dotIndex === safeIndex ? theme.accent : theme.border },
                        dotIndex === safeIndex ? styles.dotActive : undefined,
                      ]}
                    />
                  </TapPressable>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.viewport} testID="partner-marquee">
            <Animated.View style={[styles.track, { transform: [{ translateX }] }]}>
              <View style={styles.set} onLayout={measureSet} testID="partner-marquee-set">
                {partners.map((partner, tileIndex) => (
                  <TapPressable
                    key={`${partner.name}-${tileIndex}`}
                    label={`${t("partnersLabel")}: ${partner.name}`}
                    onPress={() => openSheet(partner)}
                    onPressIn={() => setPaused(true)}
                    onPressOut={() => setPaused(false)}
                    style={styles.tile}
                  >
                    <TileContent partner={partner} />
                  </TapPressable>
                ))}
              </View>
              {/* Visual repeat so the band loops without a gap; hidden from assistive tech. */}
              <View
                style={styles.set}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {partners.map((partner, tileIndex) => (
                  <View key={`dup-${partner.name}-${tileIndex}`} style={styles.tile}>
                    <TileContent partner={partner} />
                  </View>
                ))}
              </View>
            </Animated.View>
          </View>
        )}

        <TapPressable
          label={t("hideForToday")}
          onPress={hideForToday}
          hitSlop={{ top: 4, bottom: 4, left: 6, right: 6 }}
          style={styles.hideButton}
        >
          <Text style={[styles.hideGlyph, { color: theme.textMuted }]}>⋯</Text>
        </TapPressable>
      </View>

      <BottomSheet
        visible={sheetPartner !== null}
        title={sheetPartner?.name ?? ""}
        closeLabel={t("close")}
        onClose={closeSheet}
      >
        {sheetPartner ? (
          <>
            <View style={styles.sheetHeader}>
              <PartnerLogo partner={sheetPartner} size={52} />
              <View style={styles.sheetHeaderText}>
                {sheetPartner.tagline ? (
                  <Text style={[styles.sheetTagline, { color: theme.textMuted }]}>{sheetPartner.tagline}</Text>
                ) : null}
              </View>
            </View>
            <Badge label={t("sponsored")} tone="info" />
            {sheetPartner.description ? (
              <Text style={[styles.sheetDescription, { color: theme.text }]}>{sheetPartner.description}</Text>
            ) : null}
            {sheetPartner.url && isHttpsUrl(sheetPartner.url) ? (
              confirmingLeave ? (
                <>
                  <Text role="alert" style={[styles.sheetNotice, { color: theme.textMuted }]}>
                    {t("leavingApp")}
                  </Text>
                  <PrimaryButton
                    label={t("visitWebsite")}
                    onPress={openPartnerSite}
                    icon={<Icon name="globe" size={18} color={theme.accentText} />}
                  />
                  <SecondaryButton label={t("cancel")} onPress={() => setConfirmingLeave(false)} />
                </>
              ) : (
                <PrimaryButton
                  label={t("visitWebsite")}
                  onPress={() => setConfirmingLeave(true)}
                  icon={<Icon name="globe" size={18} color={theme.accentText} />}
                />
              )
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </View>
  )
})

/** Backwards-compatible alias: old imports of `PartnerTicker` now get the strip. */
export const PartnerTicker = PartnerStrip

const styles = StyleSheet.create({
  root: { width: "100%" },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: control.partnerStrip,
    marginHorizontal: space.lg,
    marginBottom: space.md,
    paddingHorizontal: space.md,
    borderRadius: radiusTokens.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.xs,
  },
  labelBox: {
    paddingRight: space.xs,
    borderRightWidth: StyleSheet.hairlineWidth,
    // Wide enough for the Ethiopic label (አጋሮቻችን) on one line where it fits.
    maxWidth: 80,
  },
  labelText: { ...typeScale.caption, fontWeight: "500", letterSpacing: 0.4 },
  main: { flex: 1, minHeight: control.targetComfortable, justifyContent: "center" },
  mainInner: { flexDirection: "row", alignItems: "center", gap: space.sm },
  viewport: {
    flex: 1,
    height: control.partnerStrip,
    justifyContent: "center",
    overflow: "hidden",
  },
  track: { flexDirection: "row", alignItems: "center" },
  set: { flexDirection: "row", alignItems: "center" },
  tile: {
    minHeight: control.targetComfortable,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  tileName: { ...typeScale.label },
  monogram: { alignItems: "center", justifyContent: "center", borderRadius: radiusTokens.sm },
  monogramText: { ...typeScale.label },
  textWrap: { flex: 1, gap: space.hair },
  name: { ...typeScale.label },
  tagline: { ...typeScale.caption, fontWeight: "400" },
  dots: { flexDirection: "row", alignItems: "center" },
  dotTarget: { width: 16, height: 20, alignItems: "center", justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: radiusTokens.pill },
  dotActive: { width: 12 },
  hideButton: {
    minWidth: 36,
    minHeight: control.targetComfortable,
    alignItems: "center",
    justifyContent: "center",
  },
  hideGlyph: { ...typeScale.heading },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: space.md },
  sheetHeaderText: { flex: 1, gap: space.hair },
  sheetTagline: { ...typeScale.body },
  sheetDescription: { ...typeScale.body },
  sheetNotice: { ...typeScale.bodyStrong },
})
