import { memo, useCallback, useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { useI18n } from "../i18n"
import type { Partner } from "../config/partners"
import { colors } from "../theme/colors"
import { type as typeScale, space, radius } from "../theme/tokens"
import { useReducedMotion } from "../theme/useReducedMotion"
import { createThemedStyles } from "../theme/theme"
import { TapPressable } from "./ui/pressable"

interface PartnerTickerProps {
  items: Partner[]
  label?: string
  durationMs?: number
}

const ITEM_SPACING = space.xxxl

function PartnerLogo({ partner }: { partner: Partner }) {
  const [failed, setFailed] = useState(false)
  if (partner.logo && !failed) {
    return (
      <Image
        source={{ uri: partner.logo }}
        style={styles.logo}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <View style={styles.monogram}>
      <Text style={styles.monogramText}>{partner.name.trim().charAt(0).toUpperCase()}</Text>
    </View>
  )
}

function PartnerItem({ partner }: { partner: Partner }) {
  return (
    <View style={styles.item} accessibilityLabel={`${partner.name}${partner.tagline ? ` — ${partner.tagline}` : ""}`}>
      <PartnerLogo partner={partner} />
      <View style={styles.itemText}>
        <Text style={styles.name} numberOfLines={1}>
          {partner.name}
        </Text>
        {partner.tagline ? (
          <Text style={styles.tagline} numberOfLines={1}>
            {partner.tagline}
          </Text>
        ) : null}
      </View>
    </View>
  )
}

function Row({ items }: { items: Partner[] }) {
  return (
    <View style={styles.row}>
      {items.map((partner, i) => (
        <PartnerItem key={`${partner.name}-${i}`} partner={partner} />
      ))}
    </View>
  )
}

export const PartnerTicker = memo(function PartnerTicker({
  items,
  label,
  durationMs = 42000,
}: PartnerTickerProps) {
  const { t } = useI18n()
  const translateX = useRef(new Animated.Value(0)).current
  const copyWidth = useRef(0)
  const currentOffset = useRef(0)
  const animRef = useRef<Animated.CompositeAnimation | null>(null)
  const paused = useRef(false)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const id = translateX.addListener(({ value }) => {
      currentOffset.current = value
    })
    return () => translateX.removeListener(id)
  }, [translateX])

  const startLoop = useCallback(
    (fromX: number, width: number, speedMs: number) => {
      animRef.current?.stop()
      if (reducedMotion || width <= 0) return
      paused.current = false
      animRef.current = Animated.loop(
        Animated.timing(translateX, {
          toValue: -width,
          duration: Math.max(500, speedMs),
          easing: Easing.linear,
          useNativeDriver: false,
          isInteraction: false,
        }),
      )
      translateX.setValue(fromX)
      animRef.current.start()
    },
    [reducedMotion, translateX],
  )

  useEffect(() => {
    if (copyWidth.current > 0 && items.length > 0) {
      startLoop(0, copyWidth.current, durationMs)
    }
    return () => animRef.current?.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, durationMs, reducedMotion])

  const onTrackLayout = (e: LayoutChangeEvent) => {
    const width = Math.floor(e.nativeEvent.layout.width / 2)
    if (width !== copyWidth.current) {
      copyWidth.current = width
      if (!paused.current) startLoop(0, width, durationMs)
    }
  }

  const handlePressIn = () => {
    if (!animRef.current) return
    paused.current = true
    animRef.current.stop()
  }

  const handlePressOut = () => {
    if (!paused.current || copyWidth.current <= 0) return
    const current = Math.min(currentOffset.current, 0)
    const remaining = Math.abs(current)
    const remainingMs = Math.max(500, (remaining / copyWidth.current) * durationMs)
    startLoop(current, copyWidth.current, remainingMs)
  }

  if (!items.length) return null

  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label.toUpperCase()}</Text> : null}
      <TapPressable
        label={t("ourPartners")}
        role="none"
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
      >
        <View style={styles.viewport}>
          <Animated.View
            style={[styles.track, { transform: [{ translateX }] }]}
            onLayout={onTrackLayout}
          >
            <Row items={items} />
            <Row items={items} />
          </Animated.View>
        </View>
      </TapPressable>
    </View>
  )
})

const styles = createThemedStyles({
  container: {
    width: "100%",
    paddingBottom: space.lg,
  },
  label: {
    textAlign: "center",
    color: colors.onBandFaint,
    ...typeScale.micro,
    letterSpacing: 4,
    marginBottom: space.md,
  },
  viewport: {
    overflow: "hidden",
    borderRadius: radius.lg,
    backgroundColor: colors.bandWell,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.bandBorder,
  },
  track: {
    flexDirection: "row",
    alignItems: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: ITEM_SPACING / 2,
    paddingVertical: space.md,
  },
  logo: {
    width: 34,
    height: 34,
    opacity: 0.75,
  },
  monogram: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.chipBg,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.bandBorderStrong,
  },
  monogramText: {
    ...typeScale.label,
    color: colors.onBandMuted,
  },
  itemText: {
    marginLeft: space.md,
  },
  name: {
    ...typeScale.caption,
    fontWeight: "600",
    color: colors.onBandMuted,
    maxWidth: 160,
  },
  tagline: {
    ...typeScale.caption,
    fontWeight: "400",
    color: colors.onBandGhost,
    maxWidth: 160,
  },
})
