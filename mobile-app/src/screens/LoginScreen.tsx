import { useCallback, useEffect, useRef, useState } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { login } from "../services/auth"
import { fetchPartnerFeed } from "../services/partners"
import { PartnerTicker } from "../components/PartnerTicker"
import { TapPressable } from "../components/ui/pressable"
import { useI18n } from "../i18n"
import type { Partner } from "../config/partners"
import { colors, type SchoolTheme } from "../theme/colors"
import { type as typeScale, space, radius, elevation } from "../theme/tokens"
import { createThemedStyles } from "../theme/theme"

interface LoginScreenProps {
  schoolUrl: string
  schoolName: string
  theme: SchoolTheme
  onSignedIn: (roleName: string | null) => void
  onMfaRequired: (mfaToken: string, setupRequired: boolean) => void
  onChangeSchool: () => void
}

type Mode = "email" | "employee"

export default function LoginScreen({ schoolUrl, schoolName, theme, onSignedIn, onMfaRequired, onChangeSchool }: LoginScreenProps) {
  const { t, language, setLanguage } = useI18n()
  const [mode, setMode] = useState<Mode>("email")
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [partners, setPartners] = useState<Partner[]>([])
  const passwordRef = useRef<React.ElementRef<typeof TextInput>>(null)

  useEffect(() => {
    fetchPartnerFeed().then(setPartners)
  }, [])

  const handleSubmit = useCallback(async () => {
    if (loading || !identifier || !password) return
    setError("")
    setLoading(true)
    try {
      const result = await login(schoolUrl, identifier, password, mode === "employee")
      if (result.mfaRequired) {
        if (result.mfaToken) {
          onMfaRequired(result.mfaToken, result.mfaSetupRequired)
        } else {
          setError(t("invalidCredentials"))
        }
        setLoading(false)
        return
      }
      onSignedIn(result.roleName)
    } catch (err) {
      setError(err instanceof Error ? err.message : t("invalidCredentials"))
    } finally {
      setLoading(false)
    }
  }, [schoolUrl, identifier, password, mode, onSignedIn, onMfaRequired, loading, t])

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
            <Text style={styles.schoolName} numberOfLines={1}>
              {t("signInTo")} {schoolName}
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.modeRow}>
              <ModeButton
                label={t("email")}
                active={mode === "email"}
                onPress={() => setMode("email")}
              />
              <ModeButton
                label={t("employeeId")}
                active={mode === "employee"}
                onPress={() => setMode("employee")}
              />
            </View>

            <Text style={styles.fieldLabel}>
              {mode === "email" ? t("email") : t("employeeId")}
            </Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder={mode === "email" ? t("emailPlaceholder") : t("employeeIdPlaceholder")}
              placeholderTextColor={colors.textSecondary}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === "email" ? "email" : "username"}
              textContentType={mode === "email" ? "emailAddress" : "username"}
              keyboardType={mode === "email" ? "email-address" : "default"}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              accessibilityLabel={mode === "email" ? t("email") : t("employeeId")}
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
              disabled={loading || !identifier || !password}
              onPress={handleSubmit}
              style={({ pressed }) => [styles.button, { backgroundColor: theme.primary }, (loading || !identifier || !password || pressed) && styles.buttonDim]}
            >
              <Text style={[styles.buttonText, { color: theme.primaryText }]}>
                {loading ? t("signingIn") : t("signIn")}
              </Text>
            </TapPressable>

            <TapPressable label={t("changeSchool")} onPress={onChangeSchool} style={styles.changeSchool}>
              <Text style={styles.changeSchoolText}>{t("changeSchool")}</Text>
            </TapPressable>
          </View>

          <View style={styles.languageRow}>
            <TapPressable
              label={t("language")}
              onPress={() => setLanguage(language === "en" ? "am" : language === "am" ? "om" : language === "om" ? "ti" : "en")}
            >
              <Text style={styles.languageText}>{t("languageShort")} • {t("language")}</Text>
            </TapPressable>
          </View>
        </ScrollView>

        <View style={styles.tickerWrap}>
          <PartnerTicker items={partners} label={t("ourPartners")} />
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

function ModeButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TapPressable
      label={label}
      role="tab"
      selected={active}
      onPress={onPress}
      style={[styles.modeButton, active && styles.modeButtonActive]}
    >
      <Text style={[styles.modeText, active && styles.modeTextActive]}>{label}</Text>
    </TapPressable>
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
  modeRow: {
    flexDirection: "row",
    backgroundColor: colors.sunken,
    borderRadius: radius.md,
    padding: space.xs,
    marginBottom: space.md + 6,
  },
  modeButton: { flex: 1, paddingVertical: space.md, borderRadius: radius.sm + 1, alignItems: "center" },
  modeButtonActive: { backgroundColor: colors.surface, ...elevation.card },
  modeText: { ...typeScale.caption, fontWeight: "600", color: colors.textSecondary },
  modeTextActive: { color: colors.textPrimary },
  fieldLabel: { ...typeScale.caption, fontWeight: "600", color: colors.textPrimary, marginBottom: space.xs, marginTop: space.xs },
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
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: space.md + 2,
    alignItems: "center",
    marginTop: space.xs,
  },
  buttonDim: { opacity: 0.55 },
  buttonText: { ...typeScale.bodyStrong },
  changeSchool: { alignItems: "center", marginTop: space.md + 2 },
  changeSchoolText: { ...typeScale.caption, fontWeight: "400", color: colors.textSecondary, textDecorationLine: "underline" },
  languageRow: { alignItems: "center", marginTop: space.md + 6, marginBottom: space.sm },
  languageText: { ...typeScale.caption, color: colors.textSecondary },
  tickerWrap: { paddingHorizontal: space.lg, paddingBottom: space.md },
})
