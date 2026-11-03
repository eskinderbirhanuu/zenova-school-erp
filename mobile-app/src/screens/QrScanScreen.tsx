import { useCallback, useRef, useState } from "react"
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"

import { TapPressable } from "../components/ui/pressable"

import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { space, type as typeScale } from "../theme/tokens"
import { scanCard, type QrScanOutcome, type ScannedStudent } from "../services/qr"
import { createThemedStyles } from "../theme/theme"

/**
 * Full-screen QR card scanner.
 *
 * The camera is only requested when this screen is opened, and the reason is
 * shown before the system prompt. Nothing is recorded, uploaded or cached: the
 * decoded string is validated against the backend and discarded.
 *
 * A scan is always verified server-side. When the network is unavailable the
 * screen says so and never claims a card was verified — the teacher can still
 * record attendance through the ordinary (queued) marking flow, which is
 * labelled as unverified when used this way.
 */

interface Props {
  baseUrl: string
  theme: SchoolTheme
  onBack: () => void
  /** Context line for the scan, e.g. "Grade 10 A · Mathematics". */
  contextLabel?: string | null
  /**
   * When present, a resolved student can be marked present for this session.
   * Returns how the mark landed so the screen reports it honestly, and throws
   * (e.g. outside the attendance window, or already marked) so the reason is
   * shown instead of a false success.
   */
  onMarkPresent?: (student: ScannedStudent) => Promise<MarkOutcome>
  onSessionExpired?: () => void
}

export type MarkOutcome = "marked" | "queued"

type Phase = "scanning" | "busy" | "result"

const RESCAN_GUARD_MS = 2500

export default function QrScanScreen({
  baseUrl,
  theme,
  onBack,
  contextLabel,
  onMarkPresent,
  onSessionExpired,
}: Props) {
  const { t } = useI18n()
  const [permission, requestPermission] = useCameraPermissions()
  const [phase, setPhase] = useState<Phase>("scanning")
  const [outcome, setOutcome] = useState<QrScanOutcome | null>(null)
  const [torch, setTorch] = useState(false)
  const [marking, setMarking] = useState(false)
  const [markResult, setMarkResult] = useState<MarkOutcome | null>(null)
  const [markError, setMarkError] = useState("")

  const lastScan = useRef<{ data: string; at: number } | null>(null)
  const busy = useRef(false)

  const handleScan = useCallback(
    async ({ data }: { data: string }) => {
      const now = Date.now()
      // Ignore the same code re-read while the camera keeps pointing at it, and
      // never start a second verification while one is in flight.
      if (busy.current) return
      if (lastScan.current && lastScan.current.data === data && now - lastScan.current.at < RESCAN_GUARD_MS) {
        return
      }
      lastScan.current = { data, at: now }
      busy.current = true
      setMarkResult(null)
      setMarkError("")
      setPhase("busy")
      try {
        const result = await scanCard(baseUrl, data)
        if (result.status === "expired_session") {
          onSessionExpired?.()
          return
        }
        setOutcome(result)
        setPhase("result")
      } catch {
        setOutcome({ status: "error", message: "" })
        setPhase("result")
      } finally {
        busy.current = false
      }
    },
    [baseUrl, onSessionExpired],
  )

  const rescan = useCallback(() => {
    lastScan.current = null
    setOutcome(null)
    setMarkResult(null)
    setMarkError("")
    setPhase("scanning")
  }, [])

  const markPresent = useCallback(async () => {
    if (!onMarkPresent) return
    setMarking(true)
    setMarkError("")
    try {
      // Only a verified card can be marked: an offline or rejected scan never
      // identifies a student, so it must not produce an attendance record.
      if (outcome?.status !== "valid") return
      setMarkResult(await onMarkPresent(outcome.student))
    } catch (error) {
      setMarkError(error instanceof Error ? error.message : t("scanError"))
    } finally {
      setMarking(false)
    }
  }, [onMarkPresent, outcome, t])

  // ── Permission states ────────────────────────────────────────────────────
  if (!permission) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    )
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain
    return (
      <View style={styles.container}>
        <Header title={t("scanTitle")} onBack={onBack} theme={theme} />
        <View style={styles.permissionCard}>
          <Text style={styles.permissionTitle}>
            {blocked ? t("cameraBlockedTitle") : t("cameraPermissionTitle")}
          </Text>
          <Text style={styles.permissionBody}>
            {blocked ? t("cameraBlockedBody") : t("cameraPermissionBody")}
          </Text>
          <TapPressable
            label={blocked ? t("openSettings") : t("allowCamera")}
            style={[styles.primaryButton, { backgroundColor: theme.primary }]}
            onPress={() => (blocked ? Linking.openSettings() : requestPermission())}
          >
            <Text style={[styles.primaryButtonText, { color: theme.primaryText }]}>
              {blocked ? t("openSettings") : t("allowCamera")}
            </Text>
          </TapPressable>
          <TapPressable label={t("cancel")} style={styles.secondaryButton} onPress={onBack}>
            <Text style={styles.secondaryButtonText}>{t("cancel")}</Text>
          </TapPressable>
        </View>
      </View>
    )
  }

  const scanning = phase === "scanning"

  return (
    <View style={styles.container}>
      <Header title={t("scanTitle")} onBack={onBack} theme={theme} />

      <View style={styles.cameraWrap}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={phase === "scanning" ? handleScan : undefined}
        />

        {/* Scan frame — purely decorative, so it is hidden from assistive tech. */}
        <View style={styles.frameOverlay} pointerEvents="none" accessible={false}>
          <View style={[styles.frame, { borderColor: theme.primary }]} />
          <Text style={styles.frameHint}>
            {contextLabel ? `${contextLabel}\n${t("scanFrameHint")}` : t("scanFrameHint")}
          </Text>
        </View>

        <TapPressable
          label={torch ? t("torchOff") : t("torchOn")}
          selected={torch}
          style={styles.torchButton}
          onPress={() => setTorch((value) => !value)}
        >
          <Text style={styles.torchText}>{torch ? t("torchOff") : t("torchOn")}</Text>
        </TapPressable>
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        {phase === "busy" ? (
          <View style={styles.rowCenter}>
            <ActivityIndicator color={theme.primary} />
            <Text style={styles.statusText}>{t("scanValidating")}</Text>
          </View>
        ) : null}

        {phase === "scanning" ? <Text style={styles.statusText}>{t("scanIdle")}</Text> : null}

        {outcome ? (
          <ResultCard
            outcome={outcome}
            theme={theme}
            markResult={markResult}
            markError={markError}
            marking={marking}
            canMark={!!onMarkPresent && outcome.status === "valid"}
            onMarkPresent={markPresent}
            onRescan={rescan}
          />
        ) : null}

        {!scanning && !outcome ? (
          <TapPressable label={t("scanAgain")} style={styles.secondaryButton} onPress={rescan}>
            <Text style={styles.secondaryButtonText}>{t("scanAgain")}</Text>
          </TapPressable>
        ) : null}
      </ScrollView>
    </View>
  )
}

function Header({ title, onBack, theme }: { title: string; onBack: () => void; theme: SchoolTheme }) {
  const { t } = useI18n()
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{title}</Text>
      <TapPressable label={t("cancel")} onPress={onBack} hitSlop={12}>
        <Text style={[styles.headerAction, { color: theme.primaryOnSurface }]}>{t("cancel")}</Text>
      </TapPressable>
    </View>
  )
}

function ResultCard({
  outcome,
  theme,
  markResult,
  markError,
  marking,
  canMark,
  onMarkPresent,
  onRescan,
}: {
  outcome: QrScanOutcome
  theme: SchoolTheme
  markResult: MarkOutcome | null
  markError: string
  marking: boolean
  canMark: boolean
  onMarkPresent: () => void
  onRescan: () => void
}) {
  const { t } = useI18n()

  if (outcome.status === "valid") {
    const s = outcome.student
    return (
      <View style={[styles.resultCard, { borderColor: theme.primary }]}>
        <Text style={styles.resultBadgeOk}>{t("scanValid")}</Text>
        <Text style={styles.studentName}>{s.fullName}</Text>
        <Text style={styles.studentMeta}>{s.studentId}</Text>
        <Text style={styles.studentMeta}>
          {[s.gradeName, s.sectionName].filter(Boolean).join(" · ") || t("noClassAssigned")}
        </Text>

        {markError ? <Text style={styles.resultBadgeError}>{markError}</Text> : null}

        {canMark ? (
          markResult ? (
            <Text style={styles.resultBadgeOk}>
              {markResult === "queued" ? t("attendanceOfflineQueued") : t("scanMarkedPresent")}
            </Text>
          ) : (
            <TapPressable
              label={marking ? t("saving") : t("scanMarkPresent")}
              disabled={marking}
              style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: marking ? 0.7 : 1 }]}
              onPress={onMarkPresent}
            >
              <Text style={[styles.primaryButtonText, { color: theme.primaryText }]}>
                {marking ? t("saving") : t("scanMarkPresent")}
              </Text>
            </TapPressable>
          )
        ) : null}

        <TapPressable label={t("scanAgain")} style={styles.secondaryButton} onPress={onRescan}>
          <Text style={styles.secondaryButtonText}>{t("scanAgain")}</Text>
        </TapPressable>
      </View>
    )
  }

  const message =
    outcome.status === "malformed"
      ? t("scanMalformed")
      : outcome.status === "rejected"
        ? outcome.reason === "expired"
          ? t("scanExpired")
          : outcome.reason === "inactive"
            ? t("scanInactive")
            : outcome.reason === "not_found"
              ? t("scanNotFound")
              : t("scanInvalid")
        : outcome.status === "wrong_type"
          ? t("scanWrongType")
          : outcome.status === "wrong_school"
            ? t("scanWrongSchool")
            : outcome.status === "offline"
              ? t("scanOffline")
              : outcome.status === "expired_session"
                ? t("sessionExpired")
                : t("scanError")

  const offline = outcome.status === "offline"

  return (
    <View style={[styles.resultCard, styles.resultCardError]}>
      <Text style={styles.resultBadgeError}>{t("scanRejected")}</Text>
      <Text style={styles.resultMessage}>{message}</Text>
      {offline ? <Text style={styles.resultHint}>{t("scanOfflineHint")}</Text> : null}

      {markError ? <Text style={styles.resultBadgeError}>{markError}</Text> : null}
      {markResult ? (
        <Text style={styles.resultBadgeOk}>
          {markResult === "queued" ? t("attendanceOfflineQueued") : t("scanMarkedPresent")}
        </Text>
      ) : null}

      <TapPressable label={t("scanRetry")} style={styles.secondaryButton} onPress={onRescan}>
        <Text style={styles.secondaryButtonText}>{t("scanRetry")}</Text>
      </TapPressable>
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  centered: { alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: space.huge,
    paddingBottom: 12,
  },
  headerTitle: { ...typeScale.heading, fontWeight: "700", color: colors.textPrimary },
  headerAction: { ...typeScale.bodyStrong },
  cameraWrap: { height: 320, backgroundColor: colors.black },
  frameOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  frame: {
    width: 200,
    height: 200,
    borderWidth: 3,
    borderRadius: 16,
    backgroundColor: "transparent",
  },
  frameHint: {
    ...typeScale.caption,
    marginTop: space.md,
    color: colors.textOnDark,
    textAlign: "center",
    paddingHorizontal: 24,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  torchButton: {
    position: "absolute",
    right: 12,
    bottom: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: 999,
  },
  torchText: { ...typeScale.caption, fontWeight: "600", color: colors.textOnDark },
  sheet: { flex: 1 },
  sheetContent: { padding: 16, gap: 12 },
  statusText: { ...typeScale.caption, color: colors.textMutedDark, textAlign: "center" },
  rowCenter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  resultCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 16,
    gap: space.xs,
  },
  resultCardError: { borderColor: colors.error },
  resultBadgeOk: { ...typeScale.label, color: colors.success },
  resultBadgeError: { ...typeScale.label, color: colors.error },
  studentName: { ...typeScale.heading, fontWeight: "700", color: colors.textPrimary },
  studentMeta: { ...typeScale.caption, color: colors.textSecondary },
  resultMessage: { ...typeScale.bodyStrong, color: colors.textPrimary },
  resultHint: { ...typeScale.caption, color: colors.textSecondary },
  permissionCard: {
    margin: 16,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 20,
    gap: space.sm,
  },
  permissionTitle: { ...typeScale.heading, fontWeight: "700", color: colors.textPrimary },
  permissionBody: { ...typeScale.label, fontWeight: "400", lineHeight: 20, color: colors.textSecondary },
  primaryButton: {
    marginTop: 8,
    borderRadius: 10,
    paddingVertical: space.md,
    alignItems: "center",
  },
  primaryButtonText: { ...typeScale.label, fontWeight: "700" },
  secondaryButton: { marginTop: 8, borderRadius: 10, paddingVertical: 12, alignItems: "center" },
  secondaryButtonText: { ...typeScale.label, color: colors.textSecondary },
})
