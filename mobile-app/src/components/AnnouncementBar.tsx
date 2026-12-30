import { useCallback, useEffect, useState } from "react"
import { Keyboard, StyleSheet, Text, View } from "react-native"
import { useI18n } from "../i18n"
import {
  ANNOUNCEMENT_MAX_LENGTH,
  fetchRemoteConfig,
  pickAnnouncement,
  type AnnouncementConfig,
} from "../services/config"
import { kvGet, kvSet } from "../services/kv"
import { useTheme } from "../theme/theme"
import { control, radius as radiusTokens, space, type as typeScale } from "../theme/tokens"
import { Icon } from "./ui/icon"
import { TapPressable } from "./ui/pressable"

/**
 * ZENOVA's own announcement bar, pinned at the bottom of the app just above the
 * partner strip. One short line, chosen in the Control Center
 * `remote_config.json` (`announcement.enabled` + `announcement.text.<lang>`).
 *
 * It is deliberately quiet: no motion, no badge counters, no pop-ups. It shows
 * only where the partner strip may show (school-select, login, home for
 * parents/teachers/staff), hides while the keyboard is open, and "Hide" keeps
 * it away for 24 hours. With no announcement configured it renders nothing.
 */

export const ANNOUNCEMENT_HIDE_KEY = "zenova.announcement.hiddenUntil"
export const ANNOUNCEMENT_HIDE_FOR_MS = 24 * 60 * 60 * 1000

interface AnnouncementBarProps {
  /** Same screen/role gate as the partner strip. */
  visible?: boolean
  /** Test seam: pass a config and skip the network fetch. */
  announcement?: AnnouncementConfig | null
}

export function AnnouncementBar({ visible = true, announcement }: AnnouncementBarProps) {
  const theme = useTheme()
  const { t, language } = useI18n()
  const [config, setConfig] = useState<AnnouncementConfig | null>(announcement ?? null)
  const [hiddenUntil, setHiddenUntil] = useState<number | null>(null)
  const [prefsLoaded, setPrefsLoaded] = useState(false)
  const [keyboardVisible, setKeyboardVisible] = useState(false)

  useEffect(() => {
    if (announcement !== undefined) {
      setConfig(announcement)
      return
    }
    let cancelled = false
    fetchRemoteConfig()
      .then((cfg) => {
        if (!cancelled) setConfig(cfg.announcement)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [announcement])

  useEffect(() => {
    let cancelled = false
    kvGet(ANNOUNCEMENT_HIDE_KEY)
      .then((raw) => {
        if (cancelled) return
        const until = raw ? Number(raw) : Number.NaN
        setHiddenUntil(Number.isFinite(until) ? until : null)
        setPrefsLoaded(true)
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

  const hide = useCallback(() => {
    const until = Date.now() + ANNOUNCEMENT_HIDE_FOR_MS
    setHiddenUntil(until)
    void kvSet(ANNOUNCEMENT_HIDE_KEY, String(until))
  }, [])

  const text = pickAnnouncement(config, language)
  const hidden = hiddenUntil !== null && hiddenUntil > Date.now()
  if (!visible || !prefsLoaded || hidden || keyboardVisible || !text) return null

  return (
    <View style={styles.root}>
      <View style={[styles.bar, { backgroundColor: theme.accentSurface, borderColor: theme.border }]}>
        <View style={[styles.badge, { backgroundColor: theme.accent }]} accessible accessibilityLabel={t("appName")}>
          <Text style={[styles.badgeText, { color: theme.accentText }]} numberOfLines={1}>
            {t("appName")}
          </Text>
        </View>
        <Text style={[styles.message, { color: theme.text }]} numberOfLines={2}>
          {text.slice(0, ANNOUNCEMENT_MAX_LENGTH)}
        </Text>
        <TapPressable
          label={t("hideForToday")}
          onPress={hide}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.hide}
        >
          <Icon name="close" size={16} color={theme.textMuted} />
        </TapPressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { width: "100%" },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: control.targetComfortable,
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radiusTokens.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.sm,
  },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: space.hair,
    borderRadius: radiusTokens.pill,
  },
  badgeText: { ...typeScale.caption, fontWeight: "700", letterSpacing: 0.4 },
  message: { ...typeScale.caption, flex: 1 },
  hide: {
    minWidth: control.targetComfortable,
    minHeight: control.targetComfortable,
    alignItems: "center",
    justifyContent: "center",
  },
})
