import { useCallback, useRef, useState } from "react"
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import { staffLogin } from "../services/staff"
import type { StaffLoginOutcome } from "../services/staffModel"
import { TapPressable } from "../components/ui/pressable"
import { Card } from "../components/ui/card"
import { TextField } from "../components/ui/text-field"
import { PrimaryButton, SecondaryButton } from "../components/ui/button"
import { useI18n } from "../i18n"
import { control, space, type as typeScale } from "../theme/tokens"
import { useTheme } from "../theme/theme"

interface StaffLoginScreenProps {
  onSignedIn: () => void
  onBack: () => void
  /** Shown when the previous session expired and the user was sent here. */
  expiryNotice?: boolean
}

/**
 * ZENOVA staff sign-in (Control Center account). One card: expiry notice when
 * relevant, 56-pt email and password fields, one primary Sign in and a quiet
 * Back action. The partner strip is never shown on staff screens.
 */
export default function StaffLoginScreen({ onSignedIn, onBack, expiryNotice = false }: StaffLoginScreenProps) {
  const { t } = useI18n()
  const ui = useTheme()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const passwordRef = useRef<React.ElementRef<typeof TextInput>>(null)

  const canSubmit = !!email && !!password && !loading

  const messageFor = useCallback(
    (outcome: StaffLoginOutcome): string => {
      switch (outcome) {
        case "invalid":
          return t("invalidCredentials")
        case "rate_limited":
          return t("tooManyAttempts")
        case "unconfigured":
          return t("ccNotConfigured")
        case "network":
          return t("networkError")
        case "ok":
          return ""
      }
    },
    [t],
  )

  const handleSubmit = useCallback(async () => {
    if (loading || !email || !password) return
    setError("")
    setLoading(true)
    const outcome = await staffLogin(email, password)
    setLoading(false)
    if (outcome === "ok") {
      onSignedIn()
      return
    }
    setError(messageFor(outcome))
  }, [email, password, loading, onSignedIn, messageFor])

  return (
    <View style={[styles.container, { backgroundColor: ui.canvas }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.frame}>
          <View style={styles.topBar}>
            <View style={[styles.mark, { backgroundColor: ui.accent }]}>
              <Text style={[styles.markText, { color: ui.accentText }]}>{t("appName").slice(0, 1)}</Text>
            </View>
            <Text style={[styles.wordmark, { color: ui.text }]}>{t("appName")}</Text>
          </View>

          <ScrollView style={styles.flex} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text accessibilityRole="header" style={[styles.headline, { color: ui.text }]}>
              {t("staffSignIn")}
            </Text>
            <Text style={[styles.subhead, { color: ui.textMuted }]}>{t("staffSignInTo")}</Text>

            <Card style={styles.card}>
              {expiryNotice ? (
                <Text role="alert" style={[styles.notice, { color: ui.danger, backgroundColor: ui.dangerSurface, borderColor: ui.danger }]}>
                  {t("staffSessionExpired")}
                </Text>
              ) : null}

              <TextField
                label={t("email")}
                value={email}
                onChangeText={(value) => {
                  setEmail(value)
                  if (error) setError("")
                }}
                placeholder={t("staffEmailPlaceholder")}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                keyboardType="email-address"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <TextField
                label={t("password")}
                inputRef={passwordRef}
                value={password}
                onChangeText={(value) => {
                  setPassword(value)
                  if (error) setError("")
                }}
                placeholder={t("passwordPlaceholder")}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
                error={error || undefined}
                rightAccessory={
                  <TapPressable
                    label={showPassword ? t("hide") : t("show")}
                    onPress={() => setShowPassword((value) => !value)}
                    style={styles.eye}
                  >
                    <Text style={[styles.eyeText, { color: ui.accent }]}>{showPassword ? t("hide") : t("show")}</Text>
                  </TapPressable>
                }
              />

              <PrimaryButton
                label={loading ? t("signingIn") : t("signIn")}
                accessibilityLabel={t("signIn")}
                onPress={handleSubmit}
                disabled={!email || !password}
                loading={loading}
                style={styles.submit}
              />
              <SecondaryButton label={t("back")} onPress={onBack} style={styles.back} />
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
  wordmark: { ...typeScale.heading, fontWeight: "800", letterSpacing: 1 },
  scrollContent: { flexGrow: 1, justifyContent: "center", padding: space.xl, paddingBottom: space.xxxl },
  headline: { ...typeScale.display },
  subhead: { ...typeScale.body, marginTop: space.xs, marginBottom: space.xl },
  card: { gap: space.xl },
  notice: {
    ...typeScale.caption,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.md,
  },
  eye: { minWidth: control.targetComfortable, minHeight: control.targetComfortable, alignItems: "center", justifyContent: "center" },
  eyeText: { ...typeScale.label, fontWeight: "700" },
  submit: { marginTop: space.xs },
  back: { marginTop: space.xs },
})
