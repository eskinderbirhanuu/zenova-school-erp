import { useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import QRCode from "react-native-qrcode-svg"
import { mfaLogin, mfaBootstrapSetup, mfaBootstrapVerify } from "../services/auth"
import { TapPressable } from "../components/ui/pressable"
import { BackupCodesGrid } from "../components/BackupCodesGrid"
import { Card } from "../components/ui/card"
import { TextField } from "../components/ui/text-field"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { Icon } from "../components/ui/icon"
import { useI18n } from "../i18n"
import type { SchoolTheme } from "../theme/colors"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface MFAScreenProps {
  schoolUrl: string
  schoolName: string
  mfaToken: string
  setupRequired: boolean
  theme: SchoolTheme
  onVerified: (roleName: string | null) => void
  onBack: () => void
}

type Phase = "setup" | "confirm" | "codes"

/**
 * Two-factor screen (verify an existing code, or bootstrap MFA for a fresh
 * privileged account: setup, confirm, backup codes). One card, a 56-pt code
 * field, one primary action and a quiet "Back to sign in". The partner strip is
 * never shown here.
 */
export default function MFAScreen({
  schoolUrl,
  schoolName,
  mfaToken,
  setupRequired,
  onVerified,
  onBack,
}: MFAScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const [code, setCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [phase, setPhase] = useState<Phase>("setup")
  const [secret, setSecret] = useState("")
  const [qrCodeUrl, setQrCodeUrl] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])

  const handleVerify = async () => {
    if (code.length !== 6 || loading) return
    setError("")
    setLoading(true)
    try {
      const result = await mfaLogin(schoolUrl, mfaToken, code)
      onVerified(result.roleName)
    } catch {
      setError(t("invalidMfaCode"))
    } finally {
      setLoading(false)
    }
  }

  const handleBeginSetup = async () => {
    if (loading || secret) return
    setError("")
    setLoading(true)
    try {
      const result = await mfaBootstrapSetup(schoolUrl, mfaToken)
      setSecret(result.secret)
      setQrCodeUrl(result.qrCodeUrl)
      setPhase("confirm")
    } catch (err) {
      setError(err instanceof Error ? err.message : t("mfaSetupHint"))
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmSetup = async () => {
    if (code.length !== 6 || loading) return
    setError("")
    setLoading(true)
    try {
      const codes = await mfaBootstrapVerify(schoolUrl, mfaToken, code)
      setBackupCodes(codes)
      setPhase("codes")
    } catch {
      setError(t("invalidMfaCode"))
    } finally {
      setLoading(false)
    }
  }

  const handleFinishSetup = async () => {
    if (loading) return
    setError("")
    setLoading(true)
    try {
      const result = await mfaLogin(schoolUrl, mfaToken, code)
      onVerified(result.roleName)
    } catch {
      setError(t("invalidMfaCode"))
    } finally {
      setLoading(false)
    }
  }

  const codeField = (
    <TextField
      label={t("mfaCode")}
      value={code}
      onChangeText={(v) => {
        setCode(v.replace(/[^0-9]/g, "").slice(0, 6))
        if (error) setError("")
      }}
      placeholder={t("mfaCodePlaceholder")}
      keyboardType="number-pad"
      autoFocus={phase !== "confirm"}
      maxLength={6}
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      returnKeyType="go"
      onSubmitEditing={setupRequired ? (phase === "confirm" ? handleConfirmSetup : handleVerify) : handleVerify}
      error={error || undefined}
    />
  )

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.frame}>
          <View style={styles.topBar}>
            <View style={[styles.mark, { backgroundColor: ui.accent }]}>
              <Text style={[styles.markText, { color: ui.accentText }]}>{t("appName").slice(0, 1)}</Text>
            </View>
            <View style={styles.brandText}>
              <Text style={[styles.wordmark, { color: ui.text }]}>{t("appName")}</Text>
              <Text style={[styles.schoolName, { color: ui.textMuted }]} numberOfLines={1}>
                {schoolName}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!setupRequired ? (
              <View style={[styles.illus, { backgroundColor: ui.accentSurface }]}>
                <Icon name="shield" size={52} color={ui.accent} />
              </View>
            ) : null}

            <Card style={styles.card}>
              {!setupRequired ? (
                <>
                  <Text accessibilityRole="header" style={[styles.verifyHeading, { color: ui.text }]}>
                    {t("mfaCode")}
                  </Text>
                  <Text style={[styles.verifyHint, { color: ui.textMuted }]}>{t("mfaHint")}</Text>
                  {codeField}
                  <PrimaryButton
                    label={loading ? t("verifying") : t("verify")}
                    onPress={handleVerify}
                    disabled={code.length !== 6}
                    loading={loading}
                    style={styles.submit}
                  />
                </>
              ) : phase === "setup" ? (
                <>
                  <Text accessibilityRole="header" style={[styles.heading, { color: ui.text }]}>
                    {t("mfaSetupTitle")}
                  </Text>
                  <Text style={[styles.hint, { color: ui.textMuted }]}>{t("mfaSetupHint")}</Text>
                  {error ? (
                    <Text role="alert" style={[styles.error, { color: ui.danger }]}>
                      {error}
                    </Text>
                  ) : null}
                  <PrimaryButton
                    label={loading ? t("verifying") : t("mfaScanCode")}
                    onPress={handleBeginSetup}
                    loading={loading}
                    style={styles.submit}
                  />
                </>
              ) : phase === "confirm" ? (
                <>
                  <Text accessibilityRole="header" style={[styles.heading, { color: ui.text }]}>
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
                  {codeField}
                  <PrimaryButton
                    label={loading ? t("verifying") : t("mfaFinishSetup")}
                    onPress={handleConfirmSetup}
                    disabled={code.length !== 6}
                    loading={loading}
                    style={styles.submit}
                  />
                </>
              ) : (
                <>
                  <Text accessibilityRole="header" style={[styles.heading, { color: ui.text }]}>
                    {t("mfaBackupCodesTitle")}
                  </Text>
                  <Text style={[styles.hint, { color: ui.textMuted }]}>{t("mfaBackupCodesHint")}</Text>
                  <BackupCodesGrid codes={backupCodes} />
                  {error ? (
                    <Text role="alert" style={[styles.error, { color: ui.danger }]}>
                      {error}
                    </Text>
                  ) : null}
                  <PrimaryButton
                    label={loading ? t("verifying") : t("mfaDone")}
                    onPress={handleFinishSetup}
                    loading={loading}
                    style={styles.submit}
                  />
                </>
              )}

              <SecondaryButton label={t("backToLogin")} onPress={onBack} style={styles.back} />
            </Card>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  frame: { flex: 1, width: "100%", maxWidth: control.maxContentWidth, alignSelf: "center" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.sm,
  },
  mark: {
    width: control.brandMark,
    height: control.brandMark,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  markText: { ...typeScale.heading, fontWeight: "800" },
  brandText: { flex: 1, gap: space.hair },
  wordmark: { ...typeScale.heading, fontWeight: "800", letterSpacing: 1 },
  schoolName: { ...typeScale.caption },
  scrollContent: { flexGrow: 1, justifyContent: "center", padding: space.xl, paddingBottom: space.xxxl },
  card: { gap: space.md },
  heading: { ...typeScale.title },
  hint: { ...typeScale.body },
  illus: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: space.lg,
  },
  verifyHeading: { ...typeScale.title, textAlign: "center" },
  verifyHint: { ...typeScale.bodySm, textAlign: "center" },
  qrWrap: {
    alignItems: "center",
    alignSelf: "center",
    padding: space.lg,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  orText: { ...typeScale.caption, textAlign: "center" },
  secret: {
    ...typeScale.label,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 1,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
  },
  error: { ...typeScale.caption },
  submit: { marginTop: space.xs },
  back: { marginTop: space.xs },
})
