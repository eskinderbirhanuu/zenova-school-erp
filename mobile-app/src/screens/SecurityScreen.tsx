import { useCallback, useEffect, useState } from "react"
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native"
import QRCode from "react-native-qrcode-svg"
import PortalScreen, { LoadingState, SectionCard } from "../components/PortalScreen"
import { TapPressable } from "../components/ui/pressable"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { space, palette, type as typeScale } from "../theme/tokens"
import { mfaSetup, mfaVerify, mfaDisable, mfaRegenerateBackupCodes, mfaStatus } from "../services/mfa"
import { SessionExpiredError } from "../services/api"
import { createThemedStyles, useTheme } from "../theme/theme"

interface SecurityScreenProps {
  schoolUrl: string
  theme: SchoolTheme
  onBack: () => void
  onSessionExpired: () => void
}

type Phase = "idle" | "setup" | "confirm" | "codes"

export default function SecurityScreen({
  schoolUrl,
  theme,
  onBack,
  onSessionExpired,
}: SecurityScreenProps) {
  const { t, language, setLanguage } = useI18n()
  const { textInverse } = useTheme()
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

  return (
    <PortalScreen theme={theme} title={t("security")} onBack={onBack}>
      {loading ? <LoadingState /> : null}
      {/* A status that could not be read leaves nothing to toggle, so say so and
          offer the retry here instead of rendering an empty screen. */}
      {!loading && !status ? (
        <SectionCard>
          <Text role="alert" style={styles.error}>{error || t("loadFailed")}</Text>
          <TapPressable
            label={t("retry")}
            onPress={() => {
              setLoading(true)
              loadStatus()
            }}
            style={[styles.button, { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.buttonText, { color: theme.primaryText }]}>{t("retry")}</Text>
          </TapPressable>
        </SectionCard>
      ) : null}
      {!loading && status && phase === "idle" ? (
        <>
          {success ? <Text role="alert" style={styles.success}>{success}</Text> : null}
          {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
          <SectionCard title={t("languageSetting")}>
            <Text style={styles.hint}>{t("languageHint")}</Text>
            <View style={styles.languageRow}>
              {(["en", "am", "om", "ti"] as const).map((option) => (
                <TapPressable
                  key={option}
                  role="radio"
                  selected={language === option}
                  label={option === "en" ? "English" : option === "am" ? "አማርኛ" : option === "om" ? "Afaan Oromoo" : "ትግርኛ"}
                  onPress={() => setLanguage(option)}
                  style={({ pressed }) => [
                    styles.languageOption,
                    language === option && styles.languageOptionActive,
                    pressed && styles.dim,
                  ]}
                >
                  <Text
                    style={[
                      styles.languageOptionText,
                      language === option && styles.languageOptionTextActive,
                    ]}
                  >
                    {option === "en" ? "English" : option === "am" ? "አማርኛ" : "Afaan Oromoo"}
                  </Text>
                </TapPressable>
              ))}
            </View>
          </SectionCard>
          <SectionCard>
            <Text style={styles.cardTitle}>{t("securityTitle")}</Text>
            <Text style={styles.hint}>{t("securityHint")}</Text>
            {status.enabled ? (
              <>
                <Text style={styles.statusEnabled}>{t("mfaEnabled")}</Text>
                <TapPressable
                  label={t("regenerateCodes")}
                  onPress={handleRegenerate}
                  disabled={busy}
                  style={({ pressed }) => [styles.secondaryButton, pressed && styles.dim]}
                >
                  <Text style={styles.secondaryText}>{t("regenerateCodes")}</Text>
                </TapPressable>
                <Text style={styles.disableHint}>{t("disableMfaHint")}</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={t("passwordPlaceholder")}
                  placeholderTextColor={colors.textSecondary}
                  style={styles.input}
                  accessibilityLabel={t("passwordPlaceholder")}
                  secureTextEntry
                  autoCapitalize="none"
                />
                <TapPressable
                  label={busy ? t("verifying") : t("disableMfa")}
                  onPress={handleDisable}
                  disabled={busy || !password}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: colors.error },
                    (busy || !password || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: textInverse }]}>
                    {busy ? t("verifying") : t("disableMfa")}
                  </Text>
                </TapPressable>
              </>
            ) : (
              <>
                <Text style={styles.statusDisabled}>{t("mfaDisabled")}</Text>
                <TapPressable
                  label={busy ? t("verifying") : t("enableMfa")}
                  onPress={handleEnable}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: theme.primary },
                    (busy || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                    {busy ? t("verifying") : t("enableMfa")}
                  </Text>
                </TapPressable>
              </>
            )}
          </SectionCard>
        </>
      ) : null}
      {!loading && phase === "confirm" ? (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <SectionCard>
            <Text style={styles.cardTitle}>{t("mfaSetupTitle")}</Text>
            <Text style={styles.hint}>{t("mfaSetupHint")}</Text>
            <View style={styles.qrWrap}>
              {qrCodeUrl ? <QRCode value={qrCodeUrl} size={176} backgroundColor={palette.light.surface} /> : null}
            </View>
            <Text style={styles.orText}>{t("mfaOrEnterSecret")}</Text>
            <Text selectable style={styles.secret}>
              {secret}
            </Text>
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/[^0-9]/g, "").slice(0, 6))}
              placeholder={t("mfaCodePlaceholder")}
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, styles.codeInput]}
              keyboardType="number-pad"
              accessibilityLabel={t("mfaCodePlaceholder")}
              maxLength={6}
            />
            {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
            <TapPressable
              label={busy ? t("verifying") : t("mfaFinishSetup")}
              onPress={handleVerifyCode}
              disabled={busy || code.length !== 6}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: theme.primary },
                (busy || code.length !== 6 || pressed) && styles.buttonDim,
              ]}
            >
              <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                {busy ? t("verifying") : t("mfaFinishSetup")}
              </Text>
            </TapPressable>
            <TapPressable label={t("back")} onPress={reset} style={styles.back}>
              <Text style={styles.backText}>{t("back")}</Text>
            </TapPressable>
          </SectionCard>
        </KeyboardAvoidingView>
      ) : null}
      {!loading && phase === "codes" ? (
        <SectionCard>
          <Text style={styles.cardTitle}>{t("mfaBackupCodesTitle")}</Text>
          <Text style={styles.hint}>{t("mfaBackupCodesHint")}</Text>
          {/* The confirmation belongs with the codes: enabling and regenerating
              both land on this screen, so a message shown only on the status
              panel would never be seen. */}
          {success ? <Text role="alert" style={styles.success}>{success}</Text> : null}
          {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
          <View style={styles.codesGrid}>
            {backupCodes.map((c) => (
              <Text key={c} selectable style={styles.backupCode}>
                {c}
              </Text>
            ))}
          </View>
          <TapPressable
            label={t("mfaDone")}
            onPress={handleFinish}
            disabled={busy}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.primary },
              (busy || pressed) && styles.buttonDim,
            ]}
          >
            <Text style={[styles.buttonText, { color: theme.primaryText }]}>{t("mfaDone")}</Text>
          </TapPressable>
        </SectionCard>
      ) : null}
    </PortalScreen>
  )
}

const styles = createThemedStyles({
  languageRow: { flexDirection: "row", gap: space.sm, marginTop: 4 },
  languageOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingVertical: space.sm,
    alignItems: "center",
  },
  languageOptionActive: { borderColor: colors.primary, backgroundColor: colors.surface },
  languageOptionText: { ...typeScale.label, color: colors.textSecondary },
  languageOptionTextActive: { color: colors.textPrimary },
  cardTitle: { ...typeScale.bodyStrong, fontWeight: "800", color: colors.textPrimary, marginBottom: space.xs },
  hint: { ...typeScale.caption, lineHeight: 19, color: colors.textSecondary },
  statusEnabled: {
    ...typeScale.label,
    color: colors.success,
    marginTop: space.sm,
    marginBottom: 4,
  },
  statusDisabled: { ...typeScale.label, color: colors.textSecondary, marginTop: space.sm, marginBottom: 4 },
  disableHint: { ...typeScale.caption, color: colors.textSecondary, marginTop: 12 },
  input: {
    ...typeScale.body,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 12,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    marginTop: 8,
  },
  codeInput: { ...typeScale.title, letterSpacing: 8, textAlign: "center" },
  qrWrap: { alignItems: "center", marginVertical: 12 },
  orText: { ...typeScale.caption, color: colors.textSecondary, textAlign: "center", marginTop: 4 },
  secret: {
    ...typeScale.label,
    color: colors.textPrimary,
    textAlign: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: space.sm,
    paddingHorizontal: 12,
    marginTop: space.xs,
    marginBottom: space.md,
    letterSpacing: 1,
  },
  codesGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginBottom: space.xs, marginTop: 12 },
  backupCode: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    ...typeScale.label,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  button: { borderRadius: 12, paddingVertical: space.md, alignItems: "center", marginTop: 16 },
  buttonDim: { opacity: 0.55 },
  buttonText: { ...typeScale.bodyStrong, fontWeight: "700", color: colors.textOnDark },
  secondaryButton: { marginTop: 12, alignItems: "center" },
  secondaryText: { ...typeScale.label, fontWeight: "700", color: colors.textPrimary, textDecorationLine: "underline" },
  error: { ...typeScale.caption, color: colors.error, marginTop: space.sm },
  success: { ...typeScale.label, color: colors.success, marginTop: space.sm },
  back: { alignItems: "center", marginTop: space.md },
  backText: { ...typeScale.caption, color: colors.textSecondary, textDecorationLine: "underline" },
  dim: { opacity: 0.7 },
})
