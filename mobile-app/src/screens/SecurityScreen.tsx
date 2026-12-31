import { useCallback, useEffect, useState } from "react"
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native"
import QRCode from "react-native-qrcode-svg"
import PortalScreen, { LoadingState, SectionCard } from "../components/PortalScreen"
import { BackupCodesGrid } from "../components/BackupCodesGrid"
import { LanguageSwitch } from "../components/ui/language-switch"
import { SegmentedControl } from "../components/ui/segmented-control"
import { useDataSaver } from "../hooks/useDataSaver"
import { TextField } from "../components/ui/text-field"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { useI18n } from "../i18n"
import type { SchoolTheme } from "../theme/colors"
import { space, type as typeScale } from "../theme/tokens"
import { mfaSetup, mfaVerify, mfaDisable, mfaRegenerateBackupCodes, mfaStatus } from "../services/mfa"
import { SessionExpiredError } from "../services/api"
import { useTheme } from "../theme/theme"

interface SecurityScreenProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}

type Phase = "idle" | "setup" | "confirm" | "codes"

/**
 * Security portal: language setting and two-factor authentication (enable,
 * verify, backup codes, regenerate, disable). Built from the shared portal
 * chrome, kit fields and buttons; no partner strip.
 */
function DataSaverCard() {
  const { t } = useI18n()
  const ui = useTheme()
  const { dataSaver, setDataSaverValue } = useDataSaver()
  return (
    <SectionCard title={t("dataSaver")}>
      <Text style={[styles.hint, { color: ui.textMuted }]}>{t("dataSaverHint")}</Text>
      <SegmentedControl
        groupLabel={t("dataSaver")}
        value={dataSaver ? "on" : "off"}
        onChange={(next) => setDataSaverValue(next === "on")}
        options={[
          { value: "off", label: t("dataSaverOff"), accessibilityLabel: t("dataSaverOff") },
          { value: "on", label: t("dataSaverOn"), accessibilityLabel: t("dataSaverOn") },
        ]}
      />
    </SectionCard>
  )
}

export default function SecurityScreen({
  schoolUrl,
  theme,
  onBack,
  onSessionExpired,
}: SecurityScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<{ enabled: boolean } | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [secret, setSecret] = useState("")
  const [qrCodeUrl, setQrCodeUrl] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [busy, setBusy] = useState(false)

  const loadStatus = useCallback(async () => {
    setError("")
    try {
      const s = await mfaStatus(schoolUrl)
      setStatus({ enabled: s.enabled })
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(t("loadFailed"))
    } finally {
      setLoading(false)
    }
  }, [schoolUrl, onSessionExpired, t])

  useEffect(() => {
    loadStatus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolUrl])

  const reset = () => {
    setPhase("idle")
    setCode("")
    setPassword("")
    setBackupCodes([])
    setSecret("")
    setQrCodeUrl("")
    setError("")
  }

  const handleEnable = async () => {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const result = await mfaSetup(schoolUrl)
      setSecret(result.secret)
      setQrCodeUrl(result.qrCodeUrl)
      setPhase("confirm")
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(err instanceof Error ? err.message : t("loadFailed"))
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyCode = async () => {
    if (code.length !== 6 || busy) return
    setBusy(true)
    setError("")
    try {
      const codes = await mfaVerify(schoolUrl, code)
      setBackupCodes(codes)
      setSuccess(t("mfaEnabledSuccess"))
      setPhase("codes")
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(t("invalidMfaCode"))
    } finally {
      setBusy(false)
    }
  }

  const handleFinish = () => {
    reset()
    setSuccess("")
    setStatus({ enabled: true })
    loadStatus()
  }

  const handleDisable = async () => {
    if (!password || busy) return
    setBusy(true)
    setError("")
    setSuccess("")
    try {
      await mfaDisable(schoolUrl, password)
      setPassword("")
      setSuccess(t("mfaDisabledSuccess"))
      setStatus({ enabled: false })
      loadStatus()
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(err instanceof Error ? err.message : t("loadFailed"))
    } finally {
      setBusy(false)
    }
  }

  const handleRegenerate = async () => {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const codes = await mfaRegenerateBackupCodes(schoolUrl)
      setBackupCodes(codes)
      setSuccess(t("codesRegenerated"))
      setPhase("codes")
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired()
        return
      }
      setError(err instanceof Error ? err.message : t("loadFailed"))
    } finally {
      setBusy(false)
    }
  }

  const successText = success ? (
    <Text role="alert" style={[styles.success, { color: ui.success }]}>
      {success}
    </Text>
  ) : null
  const errorText = error ? (
    <Text role="alert" style={[styles.error, { color: ui.danger }]}>
      {error}
    </Text>
  ) : null

  return (
    <PortalScreen theme={theme} title={t("security")} onBack={onBack}>
      {loading ? <LoadingState /> : null}
      {/* A status that could not be read leaves nothing to toggle, so say so and
          offer the retry here instead of rendering an empty screen. */}
      {!loading && !status ? (
        <SectionCard>
          <Text role="alert" style={[styles.error, { color: ui.danger }]}>
            {error || t("loadFailed")}
          </Text>
          <PrimaryButton
            label={t("retry")}
            onPress={() => {
              setLoading(true)
              loadStatus()
            }}
            style={styles.action}
          />
        </SectionCard>
      ) : null}
      {!loading && status && phase === "idle" ? (
        <>
          {successText}
          {errorText}
          <SectionCard title={t("languageSetting")}>
            <Text style={[styles.hint, { color: ui.textMuted }]}>{t("languageHint")}</Text>
            <LanguageSwitch style={styles.languageSwitch} />
          </SectionCard>
          <DataSaverCard />
          <SectionCard>
            <Text accessibilityRole="header" style={[styles.cardTitle, { color: ui.text }]}>
              {t("securityTitle")}
            </Text>
            <Text style={[styles.hint, { color: ui.textMuted }]}>{t("securityHint")}</Text>
            {status.enabled ? (
              <>
                <Text style={[styles.statusEnabled, { color: ui.success }]}>{t("mfaEnabled")}</Text>
                <SecondaryButton
                  label={t("regenerateCodes")}
                  onPress={handleRegenerate}
                  disabled={busy}
                  style={styles.action}
                />
                <Text style={[styles.disableHint, { color: ui.textMuted }]}>{t("disableMfaHint")}</Text>
                <TextField
                  label={t("passwordPlaceholder")}
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value)
                    if (error) setError("")
                  }}
                  secureTextEntry
                  autoCapitalize="none"
                  error={error || undefined}
                />
                <PrimaryButton
                  label={busy ? t("verifying") : t("disableMfa")}
                  onPress={handleDisable}
                  disabled={busy || !password}
                  loading={busy}
                  style={styles.action}
                />
              </>
            ) : (
              <>
                <Text style={[styles.statusDisabled, { color: ui.textMuted }]}>{t("mfaDisabled")}</Text>
                <PrimaryButton
                  label={busy ? t("verifying") : t("enableMfa")}
                  onPress={handleEnable}
                  disabled={busy}
                  loading={busy}
                  style={styles.action}
                />
              </>
            )}
          </SectionCard>
        </>
      ) : null}
      {!loading && phase === "confirm" ? (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <SectionCard>
            <Text accessibilityRole="header" style={[styles.cardTitle, { color: ui.text }]}>
              {t("mfaSetupTitle")}
            </Text>
            <Text style={[styles.hint, { color: ui.textMuted }]}>{t("mfaSetupHint")}</Text>
            <View style={[styles.qrWrap, { backgroundColor: ui.surface, borderColor: ui.border }]}>
              {qrCodeUrl ? <QRCode value={qrCodeUrl} size={176} backgroundColor={ui.surface} /> : null}
            </View>
            <Text style={[styles.orText, { color: ui.textMuted }]}>{t("mfaOrEnterSecret")}</Text>
            <Text
              selectable
              style={[styles.secret, { color: ui.text, backgroundColor: ui.sunken, borderColor: ui.border }]}
            >
              {secret}
            </Text>
            <TextField
              label={t("mfaCodePlaceholder")}
              value={code}
              onChangeText={(v) => {
                setCode(v.replace(/[^0-9]/g, "").slice(0, 6))
                if (error) setError("")
              }}
              keyboardType="number-pad"
              maxLength={6}
              error={error || undefined}
            />
            <PrimaryButton
              label={busy ? t("verifying") : t("mfaFinishSetup")}
              onPress={handleVerifyCode}
              disabled={busy || code.length !== 6}
              loading={busy}
              style={styles.action}
            />
            <SecondaryButton label={t("back")} onPress={reset} style={styles.action} />
          </SectionCard>
        </KeyboardAvoidingView>
      ) : null}
      {!loading && phase === "codes" ? (
        <SectionCard>
          <Text accessibilityRole="header" style={[styles.cardTitle, { color: ui.text }]}>
            {t("mfaBackupCodesTitle")}
          </Text>
          <Text style={[styles.hint, { color: ui.textMuted }]}>{t("mfaBackupCodesHint")}</Text>
          {/* The confirmation belongs with the codes: enabling and regenerating
              both land on this screen, so a message shown only on the status
              panel would never be seen. */}
          {successText}
          {errorText}
          <View style={styles.codesWrap}>
            <BackupCodesGrid codes={backupCodes} />
          </View>
          <PrimaryButton label={t("mfaDone")} onPress={handleFinish} disabled={busy} loading={busy} style={styles.action} />
        </SectionCard>
      ) : null}
    </PortalScreen>
  )
}

const styles = StyleSheet.create({
  cardTitle: { ...typeScale.bodyStrong, fontWeight: "800" },
  hint: { ...typeScale.caption, lineHeight: 19 },
  languageSwitch: { marginTop: space.sm, alignSelf: "flex-start" },
  statusEnabled: { ...typeScale.label, marginTop: space.sm },
  statusDisabled: { ...typeScale.label, marginTop: space.sm },
  disableHint: { ...typeScale.caption, marginTop: space.md },
  qrWrap: {
    alignItems: "center",
    alignSelf: "center",
    padding: space.lg,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space.sm,
  },
  orText: { ...typeScale.caption, textAlign: "center", marginTop: space.xs },
  secret: {
    ...typeScale.label,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 1,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    marginBottom: space.sm,
  },
  codesWrap: { marginTop: space.sm },
  error: { ...typeScale.caption, marginTop: space.sm },
  success: { ...typeScale.label, marginTop: space.sm },
  action: { marginTop: space.sm },
})
