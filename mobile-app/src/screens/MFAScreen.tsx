import { useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import QRCode from "react-native-qrcode-svg"
import { mfaLogin, mfaBootstrapSetup, mfaBootstrapVerify } from "../services/auth"
import { TapPressable } from "../components/ui/pressable"
import { BackupCodesGrid } from "../components/BackupCodesGrid"
import { useI18n } from "../i18n"
import { colors, type SchoolTheme } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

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

export default function MFAScreen({
  schoolUrl,
  schoolName,
  mfaToken,
  setupRequired,
  theme,
  onVerified,
  onBack,
}: MFAScreenProps) {
  const { t } = useI18n()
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

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.brand}>{t("appName")}</Text>
            <Text style={styles.schoolName} numberOfLines={1}>
              {schoolName}
            </Text>
          </View>
          <View style={styles.card}>
            {!setupRequired ? (
              <>
                <Text style={styles.heading}>{t("mfaCode")}</Text>
                <Text style={styles.hint}>{t("mfaHint")}</Text>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/[^0-9]/g, "").slice(0, 6))}
                  placeholder={t("mfaCodePlaceholder")}
                  placeholderTextColor={colors.textSecondary}
                  style={[styles.input, styles.codeInput]}
                  keyboardType="number-pad"
                  autoFocus
                  maxLength={6}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  returnKeyType="go"
                  onSubmitEditing={handleVerify}
                  accessibilityLabel={t("mfaCode")}
                />
                {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
                <TapPressable
                  label={t("verify")}
                  onPress={handleVerify}
                  disabled={loading || code.length !== 6}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: theme.primary },
                    (loading || code.length !== 6 || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                    {loading ? t("verifying") : t("verify")}
                  </Text>
                </TapPressable>
              </>
            ) : phase === "setup" ? (
              <>
                <Text style={styles.heading}>{t("mfaSetupTitle")}</Text>
                <Text style={styles.hint}>{t("mfaSetupHint")}</Text>
                {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
                <TapPressable
                  label={t("mfaScanCode")}
                  onPress={handleBeginSetup}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: theme.primary },
                    (loading || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                    {loading ? t("verifying") : t("mfaScanCode")}
                  </Text>
                </TapPressable>
              </>
            ) : phase === "confirm" ? (
              <>
                <Text style={styles.heading}>{t("mfaSetupTitle")}</Text>
                <Text style={styles.hint}>{t("mfaSetupHint")}</Text>
                <View style={styles.qrWrap}>
                  {qrCodeUrl ? (
                    <QRCode value={qrCodeUrl} size={176} backgroundColor={colors.surface} />
                  ) : null}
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
                  maxLength={6}
                  autoFocus
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  returnKeyType="go"
                  onSubmitEditing={handleConfirmSetup}
                  accessibilityLabel={t("mfaCode")}
                />
                {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
                <TapPressable
                  label={t("mfaFinishSetup")}
                  onPress={handleConfirmSetup}
                  disabled={loading || code.length !== 6}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: theme.primary },
                    (loading || code.length !== 6 || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                    {loading ? t("verifying") : t("mfaFinishSetup")}
                  </Text>
                </TapPressable>
              </>
            ) : (
              <>
                <Text style={styles.heading}>{t("mfaBackupCodesTitle")}</Text>
                <Text style={styles.hint}>{t("mfaBackupCodesHint")}</Text>
                <BackupCodesGrid codes={backupCodes} />
                {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}
                <TapPressable
                  label={t("mfaDone")}
                  onPress={handleFinishSetup}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.button,
                    { backgroundColor: theme.primary },
                    (loading || pressed) && styles.buttonDim,
                  ]}
                >
                  <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                    {loading ? t("verifying") : t("mfaDone")}
                  </Text>
                </TapPressable>
              </>
            )}
            <TapPressable label={t("backToLogin")} onPress={onBack} style={styles.back}>
              <Text style={styles.backText}>{t("backToLogin")}</Text>
            </TapPressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = createThemedStyles({
  container: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: "center", paddingHorizontal: space.xxl, paddingTop: space.xxl, paddingBottom: space.lg },
  header: { alignItems: "center", marginBottom: space.xxl },
  brand: { ...typeScale.display, fontWeight: "800", color: colors.textPrimary, letterSpacing: 1 },
  schoolName: { ...typeScale.label, color: colors.textSecondary, marginTop: space.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    ...elevation.overlay,
  },
  heading: { ...typeScale.bodyStrong, color: colors.textPrimary },
  hint: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, marginTop: space.xs, marginBottom: space.md + 2 },
  qrWrap: { alignItems: "center", marginVertical: space.md },
  orText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textAlign: "center", marginTop: space.xs },
  secret: {
    ...typeScale.caption,
    fontWeight: "700",
    color: colors.textPrimary,
    textAlign: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingVertical: space.md,
    paddingHorizontal: space.md + 2,
    marginTop: space.xs,
    marginBottom: space.md + 2,
    letterSpacing: 1,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.md,
    ...typeScale.body,
    fontWeight: "400",
    color: colors.textPrimary,
  },
  codeInput: { ...typeScale.title, letterSpacing: 8, textAlign: "center" },
  error: { ...typeScale.caption, fontWeight: "400", color: colors.error, marginTop: space.md },
  button: {
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    marginTop: space.lg,
  },
  buttonDim: { opacity: 0.55 },
  buttonText: { ...typeScale.bodyStrong },
  back: { alignItems: "center", marginTop: space.md + 2 },
  backText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textDecorationLine: "underline" },
})
