import { useCallback, useRef, useState } from "react"
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"

import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { TextField } from "../components/ui/text-field"

import { useI18n } from "../i18n"
import type { SchoolTheme } from "../theme/colors"
import { control, palette, space, type as typeScale } from "../theme/tokens"
import { scanCard, type QrScanOutcome, type ScannedStudent } from "../services/qr"
import { createBehaviorRecord } from "../services/spine"
import { useTheme, type ThemePalette } from "../theme/theme"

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
 * labelled as unverified when used this way. No partner strip on this screen.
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
  /** When true, a resolved student can also be given a behaviour note. */
  canRecordBehavior?: boolean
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
  canRecordBehavior = false,
  onSessionExpired,
}: Props) {
  const { t } = useI18n()
  const ui = useTheme()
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
      <View style={[styles.container, styles.centered, { backgroundColor: ui.canvas }]}>
        <ActivityIndicator size="large" color={ui.accent} />
      </View>
    )
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain
    return (
      <View style={[styles.container, { backgroundColor: ui.canvas }]}>
        <View style={styles.frame}>
          <Header title={t("scanTitle")} onBack={onBack} />
          <Card style={styles.permissionCard}>
            <Text accessibilityRole="header" style={[styles.permissionTitle, { color: ui.text }]}>
              {blocked ? t("cameraBlockedTitle") : t("cameraPermissionTitle")}
            </Text>
            <Text style={[styles.permissionBody, { color: ui.textMuted }]}>
              {blocked ? t("cameraBlockedBody") : t("cameraPermissionBody")}
            </Text>
            <PrimaryButton
              label={blocked ? t("openSettings") : t("allowCamera")}
              onPress={() => (blocked ? Linking.openSettings() : requestPermission())}
              style={styles.action}
            />
            <SecondaryButton label={t("cancel")} onPress={onBack} style={styles.action} />
          </Card>
        </View>
      </View>
    )
  }

  const scanning = phase === "scanning"

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <View style={styles.frame}>
        <Header title={t("scanTitle")} onBack={onBack} />

        <View style={[styles.cameraWrap, { backgroundColor: palette.dark.canvas }]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={phase === "scanning" ? handleScan : undefined}
          />

          {/* Scan frame — purely decorative, so it is hidden from assistive tech. */}
          <View style={styles.frameOverlay} pointerEvents="none" accessible={false}>
            <View style={[styles.scanFrame, { borderColor: theme.primaryText }]} />
            <Text style={[styles.frameHint, { color: ui.brandBandText, textShadowColor: ui.scrim }]}>
              {contextLabel ? `${contextLabel}\n${t("scanFrameHint")}` : t("scanFrameHint")}
            </Text>
          </View>

          <TapPressable
            label={torch ? t("torchOff") : t("torchOn")}
            selected={torch}
            style={styles.torchButton}
            onPress={() => setTorch((value) => !value)}
          >
            <Text style={[styles.torchText, { color: ui.brandBandText }]}>{torch ? t("torchOff") : t("torchOn")}</Text>
          </TapPressable>
        </View>

        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
          {phase === "busy" ? (
            <View style={styles.rowCenter}>
              <ActivityIndicator color={ui.accent} />
              <Text style={[styles.statusText, { color: ui.textMuted }]}>{t("scanValidating")}</Text>
            </View>
          ) : null}

          {phase === "scanning" ? (
            <Text style={[styles.statusText, { color: ui.textMuted }]}>{t("scanIdle")}</Text>
          ) : null}

          {outcome ? (
            <ResultCard
              outcome={outcome}
              ui={ui}
              markResult={markResult}
              markError={markError}
              marking={marking}
              canMark={!!onMarkPresent && outcome.status === "valid"}
              onMarkPresent={markPresent}
              onRescan={rescan}
              baseUrl={baseUrl}
              canRecordBehavior={canRecordBehavior}
            />
          ) : null}

          {!scanning && !outcome ? (
            <SecondaryButton label={t("scanAgain")} onPress={rescan} style={styles.action} />
          ) : null}
        </ScrollView>
      </View>
    </View>
  )
}

type Category = "positive" | "neutral" | "warning" | "negative"

/** A quick behaviour note for the student on the card that was just verified. */
function BehaviorNoteForm({ baseUrl, studentId }: { baseUrl: string; studentId: string }) {
  const { t } = useI18n()
  const ui = useTheme()
  const [category, setCategory] = useState<Category>("positive")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")

  const labels: Record<Category, string> = {
    positive: t("behaviorPositive"),
    neutral: t("behaviorNeutral"),
    warning: t("behaviorWarning"),
    negative: t("behaviorNegative"),
  }

  const pickCategory = (value: Category) => {
    setCategory(value)
    setSaved(false)
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    setError("")
    try {
      await createBehaviorRecord(baseUrl, {
        student_id: studentId,
        category,
        note: note.trim() || undefined,
      })
      setSaved(true)
      setNote("")
    } catch {
      setError(t("sendFailed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View style={[styles.behaviorWrap, { borderTopColor: ui.divider }]}>
      <Text style={[styles.behaviorTitle, { color: ui.text }]}>{t("behaviorNoteTitle")}</Text>
      <View style={styles.behaviorChips}>
        <CategoryChip value="positive" category={category} onPick={pickCategory} labels={labels} />
        <CategoryChip value="neutral" category={category} onPick={pickCategory} labels={labels} />
        <CategoryChip value="warning" category={category} onPick={pickCategory} labels={labels} />
        <CategoryChip value="negative" category={category} onPick={pickCategory} labels={labels} />
      </View>
      <TextField label={t("behaviorNoteTitle")} value={note} onChangeText={setNote} multiline />
      {error ? (
        <Text role="alert" style={[styles.resultBadgeError, { color: ui.danger }]}>
          {error}
        </Text>
      ) : null}
      {saved ? (
        <Text style={[styles.resultBadgeOk, { color: ui.success }]}>{t("behaviorSaved")}</Text>
      ) : (
        <SecondaryButton label={t("send")} onPress={save} disabled={saving} style={styles.action} />
      )}
    </View>
  )
}

function CategoryChip({
  value,
  category,
  onPick,
  labels,
}: {
  value: Category
  category: Category
  onPick: (value: Category) => void
  labels: Record<Category, string>
}) {
  const ui = useTheme()
  const active = value === category
  return (
    <TapPressable
      label={labels[value]}
      selected={active}
      onPress={() => onPick(value)}
      style={[
        styles.behaviorChip,
        { backgroundColor: active ? ui.accent : ui.surface, borderColor: active ? ui.accent : ui.border },
      ]}
    >
      <Text style={{ color: active ? ui.accentText : ui.text }}>{labels[value]}</Text>
    </TapPressable>
  )
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useI18n()
  const ui = useTheme()
  return (
    <View style={[styles.header, { borderBottomColor: ui.divider }]}>
      <Text accessibilityRole="header" style={[styles.headerTitle, { color: ui.text }]}>
        {title}
      </Text>
      <TapPressable label={t("cancel")} onPress={onBack} style={styles.headerAction}>
        <Text style={[styles.headerActionText, { color: ui.accent }]}>{t("cancel")}</Text>
      </TapPressable>
    </View>
  )
}

function ResultCard({
  outcome,
  ui,
  markResult,
  markError,
  marking,
  canMark,
  onMarkPresent,
  onRescan,
  baseUrl,
  canRecordBehavior,
}: {
  outcome: QrScanOutcome
  ui: ThemePalette
  markResult: MarkOutcome | null
  markError: string
  marking: boolean
  canMark: boolean
  onMarkPresent: () => void
  onRescan: () => void
  baseUrl: string
  canRecordBehavior: boolean
}) {
  const { t } = useI18n()

  if (outcome.status === "valid") {
    const s = outcome.student
    return (
      <Card style={[styles.resultCard, { borderColor: ui.success }]}>
        <Text style={[styles.resultBadgeOk, { color: ui.success }]}>{t("scanValid")}</Text>
        <Text style={[styles.studentName, { color: ui.text }]}>{s.fullName}</Text>
        <Text style={[styles.studentMeta, { color: ui.textMuted }]}>{s.studentId}</Text>
        <Text style={[styles.studentMeta, { color: ui.textMuted }]}>
          {[s.gradeName, s.sectionName].filter(Boolean).join(" · ") || t("noClassAssigned")}
        </Text>

        {markError ? (
          <Text role="alert" style={[styles.resultBadgeError, { color: ui.danger }]}>
            {markError}
          </Text>
        ) : null}

        {canMark ? (
          markResult ? (
            <Text style={[styles.resultBadgeOk, { color: ui.success }]}>
              {markResult === "queued" ? t("attendanceOfflineQueued") : t("scanMarkedPresent")}
            </Text>
          ) : (
            <PrimaryButton
              label={marking ? t("saving") : t("scanMarkPresent")}
              accessibilityLabel={t("scanMarkPresent")}
              disabled={marking}
              loading={marking}
              onPress={onMarkPresent}
              style={styles.action}
            />
          )
        ) : null}

        {canRecordBehavior ? <BehaviorNoteForm baseUrl={baseUrl} studentId={s.id} /> : null}

        <SecondaryButton label={t("scanAgain")} onPress={onRescan} style={styles.action} />
      </Card>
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
    <Card style={[styles.resultCard, { borderColor: ui.danger }]}>
      <Text style={[styles.resultBadgeError, { color: ui.danger }]}>{t("scanRejected")}</Text>
      <Text style={[styles.resultMessage, { color: ui.text }]}>{message}</Text>
      {offline ? <Text style={[styles.resultHint, { color: ui.textMuted }]}>{t("scanOfflineHint")}</Text> : null}

      {markError ? <Text style={[styles.resultBadgeError, { color: ui.danger }]}>{markError}</Text> : null}
      {markResult ? (
        <Text style={[styles.resultBadgeOk, { color: ui.success }]}>
          {markResult === "queued" ? t("attendanceOfflineQueued") : t("scanMarkedPresent")}
        </Text>
      ) : null}

      <SecondaryButton label={t("scanRetry")} onPress={onRescan} style={styles.action} />
    </Card>
  )
}

const styles = StyleSheet.create({
  behaviorWrap: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: space.sm,
  },
  behaviorTitle: { ...typeScale.bodyStrong },
  behaviorChips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  behaviorChip: {
    minHeight: control.targetComfortable,
    paddingHorizontal: space.md,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },

  container: { flex: 1 },
  centered: { alignItems: "center", justifyContent: "center" },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.xxl,
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { ...typeScale.heading, fontWeight: "700", flexShrink: 1 },
  headerAction: { minWidth: control.targetComfortable, minHeight: control.targetComfortable, alignItems: "flex-end", justifyContent: "center" },
  headerActionText: { ...typeScale.bodyStrong, fontWeight: "700" },
  permissionCard: { margin: space.lg, gap: space.sm },
  permissionTitle: { ...typeScale.heading, fontWeight: "700" },
  permissionBody: { ...typeScale.body },
  action: { marginTop: space.sm },
  cameraWrap: { height: 320 },
  frameOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  scanFrame: {
    width: 200,
    height: 200,
    borderWidth: 3,
    borderRadius: 16,
    backgroundColor: "transparent",
  },
  frameHint: {
    ...typeScale.caption,
    marginTop: space.md,
    textAlign: "center",
    paddingHorizontal: space.xxl,
    textShadowRadius: 4,
  },
  torchButton: {
    position: "absolute",
    right: space.md,
    bottom: space.md,
    minHeight: control.targetComfortable,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: space.md,
    borderRadius: 999,
  },
  torchText: { ...typeScale.caption, fontWeight: "600" },
  sheet: { flex: 1 },
  sheetContent: { padding: space.lg, gap: space.md },
  statusText: { ...typeScale.caption, textAlign: "center" },
  rowCenter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  resultCard: { padding: space.lg, gap: space.xs, borderWidth: 1.5 },
  resultBadgeOk: { ...typeScale.label, fontWeight: "700" },
  resultBadgeError: { ...typeScale.label, fontWeight: "700" },
  studentName: { ...typeScale.heading, fontWeight: "700" },
  studentMeta: { ...typeScale.caption },
  resultMessage: { ...typeScale.bodyStrong },
  resultHint: { ...typeScale.caption },
})
