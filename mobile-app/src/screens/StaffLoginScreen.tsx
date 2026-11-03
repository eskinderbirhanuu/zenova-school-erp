import { useCallback, useRef, useState } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { staffLogin } from "../services/staff"
import type { StaffLoginOutcome } from "../services/staffModel"
import { TapPressable } from "../components/ui/pressable"
import { useI18n } from "../i18n"
import { colors } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles, useTheme } from "../theme/theme"

interface StaffLoginScreenProps {
  onSignedIn: () => void
  onBack: () => void
  /** Shown when the previous session expired and the user was sent here. */
  expiryNotice?: boolean
}

export default function StaffLoginScreen({ onSignedIn, onBack, expiryNotice = false }: StaffLoginScreenProps) {
  const { t } = useI18n()
  const { accentText } = useTheme()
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
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.brand}>{t("appName")}</Text>
            <Text style={styles.subtitle}>{t("staffSignInTo")}</Text>
          </View>

          <View style={styles.card}>
            {expiryNotice ? (
              <Text role="alert" style={styles.notice}>
                {t("staffSessionExpired")}
              </Text>
            ) : null}
            <Text style={styles.fieldLabel}>{t("email")}</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder={t("staffEmailPlaceholder")}
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              keyboardType="email-address"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              accessibilityLabel={t("email")}
            />

            <Text style={styles.fieldLabel}>{t("password")}</Text>
            <View>
              <TextInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                placeholder={t("passwordPlaceholder")}
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={!showPassword}
                style={[styles.input, styles.inputWithAction]}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
                accessibilityLabel={t("password")}
              />
              <TapPressable
                label={showPassword ? t("hide") : t("show")}
                onPress={() => setShowPassword((v) => !v)}
                style={styles.eye}
              >
                <Text style={styles.eyeText}>{showPassword ? t("hide") : t("show")}</Text>
              </TapPressable>
            </View>

            {error ? <Text role="alert" style={styles.error}>{error}</Text> : null}

            <TapPressable
              label={t("signIn")}
              disabled={!canSubmit}
              onPress={handleSubmit}
              style={({ pressed }) => [styles.button, !canSubmit && styles.buttonDim, pressed && styles.buttonDim]}
            >
              <Text style={[styles.buttonText, { color: accentText }]}>
                {loading ? t("signingIn") : t("signIn")}
              </Text>
            </TapPressable>

            <TapPressable label={t("back")} onPress={onBack} style={styles.backRow}>
              <Text style={styles.backText}>{t("back")}</Text>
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
  subtitle: { ...typeScale.label, color: colors.textSecondary, marginTop: space.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    ...elevation.overlay,
  },
  fieldLabel: { ...typeScale.caption, fontWeight: "600", color: colors.textPrimary, marginBottom: space.xs },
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
    marginBottom: space.md,
  },
  inputWithAction: { paddingRight: space.huge + space.md },
  eye: { position: "absolute", right: space.md, top: space.md },
  eyeText: { ...typeScale.body, fontWeight: "600", color: colors.textSecondary },
  error: { ...typeScale.caption, fontWeight: "400", color: colors.error, marginBottom: space.sm },
  notice: {
    ...typeScale.caption,
    color: colors.error,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.md,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    marginTop: space.xs,
  },
  buttonDim: { opacity: 0.55 },
  buttonText: { ...typeScale.bodyStrong },
  backRow: { alignItems: "center", marginTop: space.md + 2 },
  backText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textDecorationLine: "underline" },
})
